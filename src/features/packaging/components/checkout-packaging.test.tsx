import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CheckoutPackaging } from "./checkout-packaging";

function stubOptions(options: unknown[]) {
  const f = vi.fn(async () => ({ ok: true, json: async () => ({ options }) }));
  vi.stubGlobal("fetch", f);
  return f;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it("бүх боолт дууссан бол хэсэг ч, хуучин chip ч харагдахгүй", async () => {
  const f = stubOptions([]);
  const { container } = render(
    <CheckoutPackaging value={null} onChange={vi.fn()} />,
  );
  await waitFor(() => expect(f).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 0));
  expect(container).toBeEmptyDOMElement();
  expect(screen.queryByText(/Бэлгийн боолт/)).toBeNull();
});

it("нөөцтэй боолтуудыг харуулна", async () => {
  stubOptions([{ id: "a", name: "Хар боолт", imageUrl: null, price: 3900 }]);
  render(<CheckoutPackaging value={null} onChange={vi.fn()} />);
  expect(await screen.findByText("Хар боолт")).toBeInTheDocument();
});
