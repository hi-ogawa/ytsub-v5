# Writing Docs

- Write each doc for the question its reader brings:
  - overview.md and concepts/ are explanations. They answer how the application works as a high-level picture, so a reader can follow them without the code open. They generally avoid inventorying facts that drift with small code-level changes, which would cause churn with every refactor.
- Prefer a diagram or a table to prose for a flow or a comparison, so a reader can skim it. Lead into each one with a sentence that says what it shows.
- Draw diagrams as SVG files in `images/` next to the doc. Give the SVG its own white background, so it reads the same in GitHub's light and dark themes.
