import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Cinematic from "../nexo/Cinematic.jsx";
import { KAIRO_SCENE } from "../nexo/scenes";

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  Object.defineProperty(window, "matchMedia", { configurable: true, value: vi.fn(() => ({ matches: false })) });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("KAIRO cinematic lifecycle", () => {
  it("respects muted preference and keeps one source across orientation changes", async () => {
    const { container, rerender } = render(<Cinematic {...KAIRO_SCENE} initiallyMuted onDone={() => {}} />);
    const video = container.querySelector("video")!;
    await waitFor(() => expect(video.muted).toBe(true));
    const src = video.src;
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 1400 });
    fireEvent(window, new Event("resize"));
    rerender(<Cinematic {...KAIRO_SCENE} initiallyMuted onDone={() => {}} />);
    expect(video.src).toBe(src);
    expect(video.hasAttribute("playsinline")).toBe(true);
    expect(src).toContain("/cinematics/KAIRO-presenta-a-VEGA-");
  });
  it("offers manual playback after both autoplay attempts are rejected", async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValue(new Error("NotAllowedError"));
    render(<Cinematic {...KAIRO_SCENE} onDone={() => {}} />);
    await screen.findByRole("button", { name: "Reproducir escena" });
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);
  });
  it("finishes once even if ended, Escape and skip race", () => {
    const done = vi.fn();
    const { container } = render(<Cinematic {...KAIRO_SCENE} onDone={done} />);
    fireEvent.ended(container.querySelector("video")!);
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Saltar escena" }));
    expect(done).toHaveBeenCalledTimes(1);
  });
  it("resource failure exposes accessible narration and continuation", async () => {
    const done = vi.fn();
    const { container } = render(<Cinematic {...KAIRO_SCENE} onDone={done} />);
    fireEvent.error(container.querySelector("video")!);
    expect(await screen.findByText(/No se pudo cargar el vídeo/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(done).toHaveBeenCalledTimes(1);
  });
  it("does not autoplay when reduced motion is requested", () => {
    Object.defineProperty(window, "matchMedia", { configurable: true, value: vi.fn(() => ({ matches: true })) });
    render(<Cinematic {...KAIRO_SCENE} onDone={() => {}} />);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Reproducir escena" })).toBeTruthy();
  });
});
