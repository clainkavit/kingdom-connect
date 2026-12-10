import "../test-router";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, Field } from "./form";
import { useState } from "react";

afterEach(cleanup);

it("rejects letters and shows an invalid numeric range before submission", () => {
  function Seats() {
    const [value, setValue] = useState("");
    return (
      <Field
        label="Seats"
        value={value}
        onChange={setValue}
        keyboardType="number-pad"
        validate={(v) => (Number(v) > 0 && Number(v) <= 5000 ? null : "Enter 1 to 5000 seats.")}
      />
    );
  }

  render(<Seats />);
  const input = screen.getByLabelText<HTMLInputElement>("Seats");
  fireEvent.change(input, { target: { value: "2e3" } });
  expect(input.value).toBe("");
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByText("Enter a whole number using digits only, for example 25.")).toBeTruthy();
  fireEvent.change(input, { target: { value: "5001" } });
  fireEvent.blur(input);
  expect(screen.getByText("Enter 1 to 5000 seats.")).toBeTruthy();
  fireEvent.change(input, { target: { value: "20" } });
  expect(input.value).toBe("20");
  expect(input.getAttribute("aria-invalid")).toBe("false");
});

it.each([
  [
    "date",
    "2026-02-30",
    "2026-12-15",
    "Enter a valid date as year-month-day, for example 2026-12-15.",
  ],
  ["time", "6:30 PM", "18:30", "Enter a valid time in 24-hour format, for example 18:30."],
  ["two-digit-time", "8:30", "08:30", "Enter a valid time in 24-hour format, for example 18:30."],
] as const)("shows how to fix an invalid %s before Save", (format, wrong, right, message) => {
  function Input() {
    const [value, setValue] = useState("");
    return <Field label="Schedule" format={format} value={value} onChange={setValue} />;
  }

  render(<Input />);
  const input = screen.getByLabelText("Schedule");
  fireEvent.change(input, { target: { value: wrong } });
  fireEvent.blur(input);
  const error = screen.getByText(message);
  expect(input.getAttribute("aria-describedby")).toBe(error.id);
  fireEvent.change(input, { target: { value: right } });
  expect(input.getAttribute("aria-invalid")).toBe("false");
});

const button = () => screen.getByRole("button", { name: "Send" });

describe("Button", () => {
  it("shows it is busy and ignores taps while its action runs, then is ready again", async () => {
    let finish: () => void = () => undefined;
    const onPress = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<Button label="Send" onPress={onPress} />);

    await act(async () => fireEvent.click(button()));
    expect(button().getAttribute("aria-busy")).toBe("true");
    await act(async () => fireEvent.click(button()));
    expect(onPress).toHaveBeenCalledTimes(1);

    await act(async () => finish());
    expect(button().getAttribute("aria-busy")).not.toBe("true");
    await act(async () => fireEvent.click(button()));
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it("is ready again after its action fails", async () => {
    const onPress = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(undefined);
    render(<Button label="Send" onPress={onPress} />);
    await act(async () => fireEvent.click(button()));
    expect(button().getAttribute("aria-busy")).not.toBe("true");
    await act(async () => fireEvent.click(button()));
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it("stays a plain button for an action that is not async", async () => {
    const onPress = vi.fn();
    render(<Button label="Send" onPress={onPress} />);
    await act(async () => fireEvent.click(button()));
    await act(async () => fireEvent.click(button()));
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(button().getAttribute("aria-busy")).not.toBe("true");
  });
});

describe("Field for a password", () => {
  const box = () => screen.getByLabelText("Password") as HTMLInputElement;
  const eye = (name: string) => screen.getByRole("button", { name });

  it("hides what is typed until the eye is pressed, and hides it again on a second press", async () => {
    render(<Field label="Password" value="secret123" onChange={vi.fn()} secure />);
    expect(box().type).toBe("password");
    await act(async () => fireEvent.click(eye("Show password: Password")));
    expect(box().type).not.toBe("password");
    expect(box().value).toBe("secret123");
    await act(async () => fireEvent.click(eye("Hide password: Password")));
    expect(box().type).toBe("password");
  });

  it("has no eye on a box that is not a password", () => {
    render(<Field label="Username" value="" onChange={vi.fn()} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
