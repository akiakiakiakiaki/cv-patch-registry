import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Inactive } from "@/components/inactive/Inactive";

describe("inactive content", () => {
  it("is dimmed like disabled controls and cannot be used", () => {
    render(
      <Inactive>
        <button type="button">Do it</button>
      </Inactive>,
    );
    const wrapper = screen.getByRole("button", { name: "Do it", hidden: true }).parentElement!;
    expect(wrapper).toHaveAttribute("inert");
    expect(getComputedStyle(wrapper).opacity).toBe("0.38");
  });

  it("leaves content alone when it is active", () => {
    const { container } = render(
      <Inactive inactive={false}>
        <button type="button">Do it</button>
      </Inactive>,
    );
    expect(container.firstElementChild).toBe(screen.getByRole("button", { name: "Do it" }));
  });
});
