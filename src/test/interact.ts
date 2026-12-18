import { act, fireEvent } from "@testing-library/react";

/**
 * Small interaction helpers built on `fireEvent`. `userEvent` hangs when driving Radix modals
 * inside the full TanStack route tree under jsdom, so tests that open dialogs/sheets use these.
 */
export async function click(element: Element) {
  await act(async () => {
    fireEvent.click(element);
  });
}

export async function typeInto(element: Element, value: string) {
  await act(async () => {
    fireEvent.change(element, { target: { value } });
  });
}

export async function pressEscape() {
  await act(async () => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape", code: "Escape" });
  });
}
