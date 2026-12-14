import { describe, expect, it } from "vitest";
import { render, screen } from "@solidjs/testing-library";
import ProjectList from "./ProjectList";

describe("<ProjectList />", () => {
  it("プロジェクトを並べる", () => {
    render(() => (
      <ProjectList
        projects={[
          { id: 1, name: "Web サイトのリニューアル", description: "説明 1", createdAt: "", updatedAt: "" },
          { id: 2, name: "社内ツール", description: "説明 2", createdAt: "", updatedAt: "" }
        ]}
      />
    ));

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Web サイトのリニューアル")).toBeInTheDocument();
  });
});
