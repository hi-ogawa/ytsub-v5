# Writing Docs

- Write each doc for the question its reader brings:
  - product.md, architecture.md, extension-runtime.md, data-and-sync.md, and concepts/ are explanations. They answer how the application works in a high level picture, so a reader can follow them without the code open. They generally avoid inventory the fact that drifts through the small code level changes that would cause churn with every refactor.
- Prefer a diagram or a table to prose for a flow or a comparison, so a reader can skim it.
- Draw diagrams as SVG files in `images/` next to the doc. Give the SVG its own white background, so it reads the same in GitHub's light and dark themes.
