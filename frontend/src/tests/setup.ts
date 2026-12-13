import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// jsdom no abre <dialog>: se simula para las ventanas del sitio.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

// jsdom no desplaza elementos.
Element.prototype.scrollTo ??= function () {};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
