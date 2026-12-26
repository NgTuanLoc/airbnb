import { beforeEach, describe, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen, userEvent, within } from "@/lib/test-utils";
import type { AskRequest, AssistantEvent } from "@/lib/assistant/schemas";

const assistant = vi.hoisted(() => ({ askAssistant: vi.fn() }));
vi.mock("@/lib/assistant/client", () => assistant);

import { AssistantChatBox } from "./assistant-chat-box";

type Emit = (event: AssistantEvent) => void;

// Answers each question by playing these events, in order.
function answersWith(...events: AssistantEvent[]) {
  assistant.askAssistant.mockImplementationOnce(async (_request: AskRequest, emit: Emit) => events.forEach(emit));
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  assistant.askAssistant.mockReset();
});

async function openAndAsk(question: string) {
  await userEvent.click(screen.getByRole("button", { name: "Ask the assistant" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Your question" }), `${question}{Enter}`);
}

// jsdom lays nothing out: the conversation's scroll area gets a fixed size, and its scroll position is remembered.
function fakeScrollArea() {
  const area = screen.getByRole("list", { name: "Conversation" }).parentElement!;
  const state = { top: 0 };
  Object.defineProperties(area, {
    scrollHeight: { get: () => 1000 },
    clientHeight: { get: () => 200 },
    scrollTop: { get: () => state.top, set: (value: number) => (state.top = Math.min(value, 800)) },
  });
  return {
    get top() {
      return state.top;
    },
    scrollTo(top: number) {
      state.top = top;
      fireEvent.scroll(area);
    },
  };
}

const turns = () => within(screen.getByRole("list", { name: "Conversation" })).getAllByRole("listitem").map((item) => item.textContent);

describe("AssistantChatBox", () => {
  test("opens on demand; Escape closes it and focus returns to the button", async () => {
    render(<AssistantChatBox />);
    const toggle = screen.getByRole("button", { name: "Ask the assistant" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await userEvent.click(toggle);
    expect(screen.getByRole("dialog", { name: "Ask the assistant" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Your question" })).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();
  });

  test("on a listing page, questions carry that listing", async () => {
    window.history.replaceState(null, "", "/rooms/l13");
    answersWith({ type: "text", text: "Yes, it has wifi." }, { type: "done" });
    render(<AssistantChatBox />);

    await openAndAsk("Does it have wifi?");

    expect(assistant.askAssistant).toHaveBeenCalledWith(
      { messages: [{ role: "user", text: "Does it have wifi?" }], listingId: "l13" },
      expect.any(Function),
      expect.anything(),
    );
  });

  test("shows the answer as it streams, then links to the places it found", async () => {
    answersWith(
      { type: "text", text: "Two cabins" },
      { type: "text", text: " fit." },
      { type: "listings", listings: [{ id: "l13", title: "Pine cabin", city: "Aspen", pricePerNight: 180, rating: 4.8 }] },
      { type: "done" },
    );
    render(<AssistantChatBox />);

    await openAndAsk("Cabins in Aspen?");

    expect(await screen.findByText("Two cabins fit.")).toBeInTheDocument();
    expect(turns()).toEqual([expect.stringContaining("You: Cabins in Aspen?"), expect.stringContaining("Assistant: Two cabins fit.")]);
    const place = screen.getByRole("link", { name: /Pine cabin/ });
    expect(place).toHaveAttribute("href", "/rooms/l13");
    expect(place).toHaveTextContent("Aspen");
    expect(place).toHaveTextContent("$180");
  });

  test("each place it found shows with its photo, or a grey square when it has none", async () => {
    answersWith(
      { type: "text", text: "Two cabins." },
      {
        type: "listings",
        listings: [
          { id: "l13", title: "Pine cabin", city: "Aspen", pricePerNight: 180, rating: 4.8, photo: "https://example.com/pine-1.jpg" },
          { id: "l14", title: "Lakeside loft", city: "Aspen", pricePerNight: 150, rating: 4.9, photo: null },
        ],
      },
      { type: "done" },
    );
    render(<AssistantChatBox />);

    await openAndAsk("Cabins in Aspen?");

    const pine = await screen.findByRole("link", { name: /Pine cabin/ });
    expect(pine.querySelector("img")?.getAttribute("src")).toContain(encodeURIComponent("https://example.com/pine-1.jpg"));
    const loft = screen.getByRole("link", { name: /Lakeside loft/ });
    expect(loft.querySelector("img")).toBeNull();
    expect(loft.querySelector("[data-testid='photo-placeholder']")).not.toBeNull();
  });

  test("shows the model's Markdown as plain text", async () => {
    // Small models write Markdown even when told not to, and a mark can be split across the stream's pieces.
    answersWith({ type: "text", text: "### Two picks\nThe *" }, { type: "text", text: "*Pine cabin** is $180 a night." }, { type: "done" });
    render(<AssistantChatBox />);

    await openAndAsk("Cheapest cabin?");

    expect(await screen.findByText("Two picks The Pine cabin is $180 a night.")).toBeInTheDocument();
    expect(turns()[1]).toBe("Assistant: Two picks\nThe Pine cabin is $180 a night.");
    expect(screen.getByRole("status")).toHaveTextContent("Assistant: Two picks The Pine cabin is $180 a night.");
  });

  test("says it's thinking until the first words arrive", async () => {
    assistant.askAssistant.mockImplementationOnce(() => new Promise(() => {}));
    render(<AssistantChatBox />);

    await openAndAsk("Hello?");

    expect(screen.getByText("Thinking…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  test("follow-up questions carry the conversation so far", async () => {
    answersWith({ type: "text", text: "The Pine cabin is $180 a night." }, { type: "done" });
    answersWith({ type: "text", text: "Yes." }, { type: "done" });
    render(<AssistantChatBox />);

    await openAndAsk("Cheapest cabin?");
    await screen.findByText("The Pine cabin is $180 a night.");
    await userEvent.type(screen.getByRole("textbox", { name: "Your question" }), "Does it have a hot tub?{Enter}");

    expect(assistant.askAssistant).toHaveBeenLastCalledWith(
      {
        messages: [
          { role: "user", text: "Cheapest cabin?" },
          { role: "assistant", text: "The Pine cabin is $180 a night." },
          { role: "user", text: "Does it have a hot tub?" },
        ],
        listingId: null,
      },
      expect.any(Function),
      expect.anything(),
    );
  });

  test("follow-up questions carry the places an answer showed, ids and all", async () => {
    // So "is the first one free?" can be looked up: the answer's text names places by title only.
    answersWith(
      { type: "text", text: "Try the Pine cabin." },
      { type: "listings", listings: [{ id: "l13", title: "Pine cabin", city: "Aspen", pricePerNight: 180, rating: 4.8 }] },
      { type: "done" },
    );
    answersWith({ type: "text", text: "Yes." }, { type: "done" });
    render(<AssistantChatBox />);

    await openAndAsk("A cabin in Aspen?");
    await screen.findByText("Try the Pine cabin.");
    await userEvent.type(screen.getByRole("textbox", { name: "Your question" }), "Is it free May 3 to 6?{Enter}");

    const second = assistant.askAssistant.mock.calls[1][0] as AskRequest;
    expect(second.messages[1]).toEqual({ role: "assistant", text: "Try the Pine cabin.\nPlaces shown: Pine cabin (l13)" });
  });

  test("keeps the newest words in view, unless the guest scrolled up to read", async () => {
    let emit!: Emit;
    let finish!: () => void;
    assistant.askAssistant.mockImplementationOnce((_request: AskRequest, onEvent: Emit) => {
      emit = onEvent;
      return new Promise<void>((resolve) => (finish = resolve));
    });
    render(<AssistantChatBox />);
    await userEvent.click(screen.getByRole("button", { name: "Ask the assistant" }));
    const area = fakeScrollArea();

    await userEvent.type(screen.getByRole("textbox", { name: "Your question" }), "Cabins?{Enter}");
    act(() => emit({ type: "text", text: "Two cabins" }));
    expect(area.top).toBe(800);

    area.scrollTo(300);
    act(() => emit({ type: "text", text: " fit." }));
    expect(area.top).toBe(300);
    await act(async () => finish());

    // A new question goes back to the bottom.
    answersWith({ type: "text", text: "Yes." }, { type: "done" });
    await userEvent.type(screen.getByRole("textbox", { name: "Your question" }), "Wifi?{Enter}");
    expect(await screen.findByText("Yes.")).toBeInTheDocument();
    expect(area.top).toBe(800);
  });

  test("shows a failure and lets the guest ask again", async () => {
    answersWith({ type: "text", text: "Let me" }, { type: "error", message: "The assistant couldn't answer just now. Try again in a moment." });
    assistant.askAssistant.mockImplementationOnce(async () => Promise.reject(new Error("You're asking quickly. Wait a minute and try again.")));
    render(<AssistantChatBox />);

    await openAndAsk("Hello?");
    expect(await screen.findByRole("alert")).toHaveTextContent("The assistant couldn't answer just now");
    await userEvent.type(screen.getByRole("textbox", { name: "Your question" }), "Hello again?{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("You're asking quickly");
    expect(screen.getByRole("textbox", { name: "Your question" })).toBeEnabled();
    // Failed answers aren't sent back as history.
    const second = assistant.askAssistant.mock.calls[1][0] as AskRequest;
    expect(second.messages).toEqual([{ role: "user", text: "Hello?" }, { role: "user", text: "Hello again?" }]);
  });
});

describe("AssistantChatBox on phones", () => {
  test("the Ask button shows just its icon below md, so it covers less of the page", () => {
    render(<AssistantChatBox />);
    const label = within(screen.getByRole("button", { name: "Ask the assistant" })).getByText("Ask");
    expect(label.className).toContain("sr-only");
    expect(label.className).toContain("md:not-sr-only");
  });
});
