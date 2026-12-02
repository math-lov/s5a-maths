# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are students in Class 5A at S.K.H. Bishop Baker Secondary School (2026–2027). They use the site while revising school quizzes and textbook exercises: working through one question at a time, checking their answers, and learning from the worked reasoning. No other primary audience was confirmed.

## Product Purpose

The site presents every question from the class's quizzes and textbook exercises on its own page, with the question in English as it appears on the paper and a bilingual step-by-step solution alongside it. Success means a student can attempt a question, submit an answer before seeing the result, understand why the answer is correct, and record their own progress without a teacher present.

## Positioning

Exam-faithful per-question review. The product keeps the original English question wording, places the solution on the same page, and makes the student submit an answer before answers or explanations are revealed. Bilingual explanations, common-error notes, transferable tips, interactive demonstrations, and synchronised geometry figures explain the reasoning rather than merely giving the result. A generic solution bank or a class analytics dashboard would not truthfully claim the same review workflow.

## Operating Context

Students enter through a home page of quiz reviews and classwork chapters, open a chapter to choose a section, then use an overview page before moving to individual question pages. The interface offers Chinese, English, and bilingual modes, with bilingual as the default. Multiple-choice, quick-check, and long-question answers are submitted before feedback; long questions use per-part input boxes. Explanations can be revealed step by step, and progress is kept in the student's own browser.

Teachers add or revise content in `data/src/*.json`; `data/*.js` is generated and must never be hand-edited. The published site is GitHub Pages at `https://math-lov.github.io/s5a-maths/`, from the `math-lov/s5a-maths` repository. Original paper and textbook files are kept locally for verification and are not published.

## Capabilities and Constraints

- **Exam-faithful language:** question stems stay in natural written English matching the paper; explanations and interface copy are bilingual; mathematical notation stays in English; parallel lines are written `//`; student-labelling language is not used.
- **Static, offline-capable web:** plain HTML/CSS/JS with no frontend framework, self-hosted KaTeX, no CDN font dependency, and GitHub Pages deployment.
- **Single source of truth:** hand-edit only `data/src/`; generated `data/*.js` files are overwritten by the build.
- **Attempt before answer:** submissions are checked only after the student presses Submit; wrong first attempts can be retried before the correct answer is revealed.
- **Local-only progress:** progress is stored in the student's browser under `s5a-progress:v1`; it is not uploaded, graded centrally, or ranked.
- **Explanation support:** worked steps include marking codes, traps, tips, optional alternative methods, interactive demos, and stepwise geometry figures where they genuinely clarify the concept.
- **Printable support:** English-only DOCX worksheets can be generated from a part's JSON with a front answer sheet and a “How to work through this paper” section. This is an available capability, not a confirmed binding constraint.
- **Release gate:** every change must pass `tools/build.py` with zero errors and zero warnings and `tools/smoke_test.js` in full before commit and push; commit messages must state both the change and the verification result.
- **Undecided product facts:** none recorded in this init round.

## Brand Commitments

The product is named “5A 數學溫習站 / 5A Maths Revision” for Class 5A at S.K.H. Bishop Baker Secondary School. Its tagline is “中五A班專用 · 逐題檢討，一題一頁 / Built for class 5A · one question per page”. English copy must read as natural written English, not controlled or mechanical technical English. The site is one of three linked revision sites; the others are DSE Pass and the Endeavour study site.

## Evidence on Hand

- `README.md`: product overview, content principles, release workflow, design history.
- `docs/ADD-CONTENT-HANDOFF.md`: file map, question schema, long-form content rules, current content status.
- `docs/UI-DESIGN-HANDOFF.md`: bilingual rendering rules, component semantics, screenshot workflow.
- `data/src/site.json`: live site name, school, class, parts, chapters, and section metadata.
- `data/raw/`: source transcripts and verification notes; `source/`: local-only original papers and textbook files.
- Live site: `https://math-lov.github.io/s5a-maths/`; repository: `https://github.com/math-lov/s5a-maths`.
- No testimonials, customer benchmarks, pricing, or licensing claims were supplied; future work must not fabricate them.

## Product Principles

1. **Keep the paper intact.** The student should meet the same English question wording and marking expectations as in the exam.
2. **Attempt before explanation.** The student commits to an answer before feedback or worked steps become available.
3. **Explain the reasoning.** Every solution should show why, where errors arise, and what can be carried forward.
4. **Treat the data as the product.** Content lives in `data/src/`; generation and verification protect it from drift.
5. **Respect the student.** Progress stays private, language never labels ability, and explanations are available without fetching external assets.

## Accessibility & Inclusion

The site is bilingual by default and supports Chinese, English, and side-by-side modes. Question pages use a mobile-first single-column layout. System fonts and self-hosted KaTeX avoid dependence on external CDNs, which matters on restricted school networks. No formal accessibility standard was established in this init round.
