import { describe, expect, it } from "vitest";
import { checklistStatus, startTaskDescription } from "@/lib/task-content";

const item = (id: string, attrs: string) =>
  `<li data-type="taskItem" data-did="${id}" ${attrs}><label><input type="checkbox"></label><div><p>${id}</p></div></li>`;

describe("Start task", () => {
  it("marks the first pending deliverable in progress so the task becomes In progress", () => {
    const html = `<ul data-type="taskList">${item("one", 'data-status="completed" data-checked="true"')}${item("two", 'data-status="pending" data-checked="false"')}${item("three", 'data-checked="false"')}</ul>`;
    const started = startTaskDescription(html);
    expect(started).toContain('data-did="two" data-status="in_progress"');
    expect(started).not.toContain(
      'data-did="three" data-checked="false" data-status="in_progress"',
    );
    expect(checklistStatus(started, "To do")).toBe("In progress");
  });

  it("leaves a task without deliverables unchanged", () => {
    expect(startTaskDescription("<p>Call the client</p>")).toBe("<p>Call the client</p>");
  });
});
