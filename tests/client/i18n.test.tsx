import { render } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import { HintToggle } from "../../src/client/components/HintToggle";
import { createMessages, formatMessage, MessagesProvider } from "../../src/client/i18n";

describe("i18n", () => {
  it("substitutes placeholders and leaves unknown ones intact", () => {
    expect(formatMessage("Question {number}", { number: 2 })).toBe("Question 2");
    expect(formatMessage("Hello {missing}")).toBe("Hello {missing}");
  });

  it("applies known overrides and ignores unknown keys", () => {
    const messages = createMessages({
      "hint.show": "Tipp anzeigen",
      "not.a.real.key": "ignored",
    });
    expect(messages["hint.show"]).toBe("Tipp anzeigen");
    expect((messages as Record<string, string>)["not.a.real.key"]).toBeUndefined();
  });

  it("keeps English defaults for keys that are not overridden", () => {
    const messages = createMessages({ "hint.show": "Tipp anzeigen" });
    expect(messages["hint.hide"]).toBe("Hide hint");
  });

  it("renders overridden strings through the provider", () => {
    const html = render(
      <MessagesProvider messages={createMessages({ "hint.show": "Tipp anzeigen" })}>
        <HintToggle html="<p>Hint</p>" />
      </MessagesProvider>,
    );
    expect(html).toContain("Tipp anzeigen");
  });
});
