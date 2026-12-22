import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SavedCheckouts } from "@/features/checkout/components/saved-checkouts";
import { OrderTabs, OrderTotalCount } from "./order-tabs";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

/**
 * «Миний захиалга» → «Дараа» табын тоо (2026-12-21, бодит iPhone): «Дараа 2»
 * байхад нэгийг «Устгах» дарахад мөр алга болсон ч тоо 2 хэвээр байв — тоо нь
 * серверийн зурсан утга, жагсаалт нь клиентийн query байсан.
 */

const GOODS_ROW = {
  id: "11111111-1111-4111-8111-111111111111",
  buy_now: false,
  items: [
    {
      key: "v1",
      variantId: "v1",
      productId: "p1",
      brand: "Coach",
      name: "Floral",
      image: null,
      ml: 5,
      qty: 1,
      unitPrice: 18000,
    },
  ],
  collections: [],
  extras: [],
  draft: {},
  gift_card: null,
  created_at: "2026-12-20T10:00:00Z",
};
const GIFT_ROW = {
  id: "22222222-2222-4222-8222-222222222222",
  buy_now: true,
  items: [],
  collections: [],
  extras: [],
  draft: {},
  gift_card: { designId: "d1", recipientName: "Сараа", amount: 50000 },
  created_at: "2026-12-21T10:00:00Z",
};

function stubApi({ deleteOk }: { deleteOk: boolean }) {
  let rows = [GIFT_ROW, GOODS_ROW];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "DELETE") {
      if (!deleteOk) return new Response("{}", { status: 500 });
      const id = url.split("/").pop();
      rows = rows.filter((r) => r.id !== id);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return new Response(JSON.stringify({ saved: rows }), { status: 200 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

function renderTabs() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <OrderTotalCount orders={3} savedFallback={2} />
      <OrderTabs
        tabs={[
          { value: "all", label: "Бүгд", count: 3 },
          { value: "saved", label: "Дараа захиалах", count: 2 },
        ]}
        initialTab="saved"
        orders={[]}
        saved={<SavedCheckouts emptyState={<p>Хоосон</p>} />}
        empty={{
          all: null,
          active: null,
          saved: <p>Хоосон</p>,
          delivered: null,
          cancelled: null,
        }}
      />
    </QueryClientProvider>,
  );
}

function savedTab() {
  return screen.getByRole("tab", { name: /Дараа захиалах/ });
}

async function deleteFirstCard() {
  const cards = await screen.findAllByText("Хадгалсан захиалга");
  expect(cards).toHaveLength(2);
  await userEvent.click(screen.getAllByRole("button", { name: "Устгах" })[0]);
  const dialog = await screen
    .findByRole("alertdialog")
    .catch(() => screen.findByRole("dialog"));
  await userEvent.click(within(dialog).getByRole("button", { name: "Устгах" }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("«Дараа» tab count", () => {
  it("drops with the list after a delete (gift card), no reload needed", async () => {
    stubApi({ deleteOk: true });
    renderTabs();
    await waitFor(() => expect(savedTab().textContent).toContain("2"));
    expect(screen.getByText("5 захиалга")).toBeTruthy();

    await deleteFirstCard();

    await waitFor(() =>
      expect(screen.getAllByText("Хадгалсан захиалга")).toHaveLength(1),
    );
    expect(savedTab().textContent).toContain("1");
    expect(savedTab().textContent).not.toContain("2");
    expect(screen.getByText("4 захиалга")).toBeTruthy();
  });

  it("drops to no badge when the last goods entry goes", async () => {
    stubApi({ deleteOk: true });
    renderTabs();
    await deleteFirstCard();
    await waitFor(() =>
      expect(screen.getAllByText("Хадгалсан захиалга")).toHaveLength(1),
    );
    await userEvent.click(screen.getByRole("button", { name: "Устгах" }));
    const dialog = await screen
      .findByRole("alertdialog")
      .catch(() => screen.findByRole("dialog"));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Устгах" }),
    );
    expect(await screen.findByText("Хоосон")).toBeTruthy();
    expect(savedTab().textContent).not.toMatch(/\d/);
  });

  it("keeps list and count together when the delete fails", async () => {
    stubApi({ deleteOk: false });
    renderTabs();
    await deleteFirstCard();
    // Optimistic хасалт буцаж сэргэнэ — жагсаалт 2, тоо 2.
    await waitFor(() =>
      expect(screen.getAllByText("Хадгалсан захиалга")).toHaveLength(2),
    );
    expect(savedTab().textContent).toContain("2");
    expect(screen.getByText("5 захиалга")).toBeTruthy();
  });
});
