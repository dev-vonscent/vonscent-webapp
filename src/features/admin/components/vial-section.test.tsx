import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { VialSection } from "./vial-section";

function setup(props: Partial<React.ComponentProps<typeof VialSection>> = {}) {
  const onSave = vi.fn().mockResolvedValue(true);
  render(
    <VialSection
      initialVial={null}
      gender="female"
      galleryStyle="pink"
      busy={false}
      onSave={onSave}
      {...props}
    />,
  );
  return { onSave };
}

const radio = (name: RegExp) => screen.getByRole("radio", { name });

describe("VialSection", () => {
  it("хүйсээр үед хүйсний өнгө сонгогдож «Хүйсээр» гэж бичигдэнэ", () => {
    setup();
    expect(radio(/Ягаан сав/)).toHaveAttribute("aria-checked", "true");
    expect(radio(/Ягаан сав/)).toHaveTextContent("Хүйсээр");
    expect(radio(/Хар сав/)).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByRole("radio", { name: /Нэмэхгүй/ })).toBeNull();
  });

  it("өнгө сонгоход цутгах сав + галерейг нэг хүсэлтээр хадгална", async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    await user.click(radio(/Хар сав/));
    expect(onSave).toHaveBeenCalledWith(
      { vial: "black", gallery: true },
      expect.any(Function),
    );
    expect(radio(/Хар сав/)).toHaveAttribute("aria-checked", "true");
  });

  it("сонгогдсон өнгийг дахин дарахад хүсэлт явахгүй", async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    await user.click(radio(/Ягаан сав/));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("галерейн зураг зөрвөл анхааруулж, тааруулна", async () => {
    const user = userEvent.setup();
    const { onSave } = setup({ initialVial: "black", galleryStyle: "pink" });
    expect(screen.getByText(/таарахгүй байна/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Тааруулах" }));
    expect(onSave).toHaveBeenCalledWith(
      { vial: "black", gallery: true },
      expect.any(Function),
    );
  });

  it("галерейн чекбоксоор зургийг хасна", async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    await user.click(screen.getByRole("checkbox"));
    expect(onSave).toHaveBeenCalledWith(
      { vial: "auto", gallery: false },
      expect.any(Function),
    );
  });
});
