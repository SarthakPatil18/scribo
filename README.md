# Scribo

Write. Explore. Understand.

Scribo is a whiteboard that solves a maths question where you wrote it. Upload a worksheet or draw on the page, mark the question, and ask out loud or by typing. The steps land on the canvas.

Live site: [scribo-715206766787.asia-south1.run.app](https://scribo-715206766787.asia-south1.run.app)

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The board is at `/canvas`.

Copy `.env.example` to `.env.local` and set:

| Variable | What it does |
| --- | --- |
| `GEMINI_API_KEY` | Lets Scribo solve questions and speak the answer. Without it the app still loads and shows a red banner. |
| `TLDRAW_LICENSE_KEY` | Keeps the drawing board visible on a public site. Not required on localhost. |

Voice input uses the browser speech API and works in Chrome and Edge. The text field at the bottom of the canvas works in every browser.

A sample worksheet ships at `public/sample-math.pdf`. Rebuild it with `npm run sample-pdf`.

## Ask Scribo

1. Upload a PDF, or write the question with the draw tool.
2. Drag a box around one question. A rough selection is enough.
3. Say “Scribo, help me solve this”, or type that and press Enter.

Printed questions get the working to the right. Handwriting gets it underneath. “Scribo, explain this” gives a short explanation instead of a full solution. “Scribo, hint” gives only the next step. “Scribo, check this” says whether the work is right and what to fix, without writing out a full solution. Saying only “Scribo” leaves a listening note and does not call the model. With a question selected, a real request is enough.

The board stays in this browser. A refresh keeps the page.

The microphone starts on. Mute it with the mic button. Typing still works while it is muted. Read aloud speaks the answer once it exists. If voice fails, the steps still land on the board and a short note says voice is unavailable. Turn read aloud off with the same button.

Finish a line with an equals sign and Scribo writes the missing value there. `2 + 3 =`, a drawn equals mark, or “two plus three is equal to” all do this.

## Deploy

The production app runs on Google Cloud Run from the `main` branch. Set `GEMINI_API_KEY` and `TLDRAW_LICENSE_KEY` on the service, then deploy a new revision. The license key has to allow the Cloud Run hostname.
