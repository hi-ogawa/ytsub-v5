# Writing Docs

- Write each doc for the question its reader brings:
  - product.md, architecture.md, extension-runtime.md, data-and-sync.md, and concepts/ are explanations. They answer how the application works, such as what each part is responsible for, how data and messages flow between parts, and why a design solves its problem, so a reader can follow them without the code open. They do not inventory component trees, function names, or file lists, which the code already shows and which churn with every refactor.
  - references.md is a reference. It answers which outside projects are useful for what.
  - development.md, e2e.md, deployment.md, and chrome-store-submissions.md are guides. They answer what to do, including what to run when a command rejects something.
- Keep only what stays true across bug fixes and small features: the parts, the flows between them, the reasons behind a design, and the commands to run. A sentence that a fix or a small feature would change, such as an edge-case rule, a helper list, or a measured timing, belongs where it is enforced, in a test, a code comment, or AGENTS.md.
- Edit a doc when a part, a flow, a reason, or a command changes. When a change would edit a sentence only to keep a behavior detail current, remove the sentence instead.
- Explain each flow or reason in one doc, and link to it from the others.
- Prefer a diagram or a table to prose for a flow or a comparison, so a reader can skim it.
- Keep the learner's story in product.md and how the system is built in the other explanations, so a reader who wants one doesn't have to skip over the other.
- Use Title Case for headings. In explanations, phrase each section heading as the action the section explains, such as "Route Background Calls Through a YouTube Tab", and keep plain labels for lists such as "References".
- Draw diagrams as SVG files in `images/` next to the doc. Give the SVG its own white background, so it reads the same in GitHub's light and dark themes.
