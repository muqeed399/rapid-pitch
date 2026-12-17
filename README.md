# Rapid Pitch v5

A local review room for any project idea. Three reviewers share one model: Customer (needs and adoption), Builder (first build and pilot), and Developer (software workflow and reliability).

## Start on Windows

1. Extract this ZIP into a new folder. Leave any older version in its own folder.
2. If the older version is running, stop it in its PowerShell window with Ctrl+C. Do not disable Smart App Control or unblock a blocked launcher.
3. Open the new folder in File Explorer and press Alt+D. Type `powershell` and press Enter.
4. Run `py -3.12 app.py` and keep PowerShell open.
5. Open http://127.0.0.1:8765 and click **Start Review** after entering an idea.

Python 3.12 is sufficient; there are no third-party Python dependencies. This package does not use a downloaded Windows launcher.

## Start with Docker

With Docker Desktop running, open a terminal in this folder and run:

```sh
docker compose up --build
```

Open http://127.0.0.1:8765. Stop the native app first if it already uses that port.
The container publishes the page only on loopback. Practice works without Ollama.
For Local AI, the container connects to your host Ollama at
`http://host.docker.internal:11434`. If Docker cannot reach Ollama, use the native
startup above or set `RAPID_PITCH_OLLAMA` to an address reachable from the container
before starting Compose. The app uses the existing model on the host.

## Pick a mode

- **Practice:** No model or key needed. English, Hindi and Telugu preset questions with rule-based scoring. The score explanation is in English; English answers work best with Practice scoring.
- **Local AI:** Start Ollama and choose an installed model (run `ollama list` to see names). **Test Ollama model** checks the selected model. The default field is `qwen2.5-coder:7b`. This app calls Ollama on localhost and needs no API key.
- **Online AI:** Choose an OpenAI model accessible to your own API project, enter its API key in the masked field, then **Test OpenAI connection**. The separate OpenAI API can incur charges. Pitches and answers that you submit in this mode go to OpenAI. The key stays in memory, is not saved to disk or included in reports, and is cleared on reset or refresh. Do not put a key in source files, commit it, or paste it into chat.

## Panel Debate

Enter a pitch, select **Local AI · Ollama** or **Online AI**, and click **Run Panel Debate**.
Each reviewer gives an independent assessment and a 1–5 readiness rating. The lowest
and highest ratings determine the two reviewers who challenge and answer each other.
The Chair reads the exchange before giving a decision and one measurable next test.
Select **Listen** beside any reviewer’s turn to hear it with that reviewer’s voice.

Under **Panel Debate assumptions and sources**, enter any figures you want the panel
to consider. Rapid Pitch calculates per-unit contribution, contribution margin,
monthly break-even units and annual market revenue from compatible inputs. The
market estimate assumes the entire entered target group buys at the stated price
and frequency. The panel receives the calculations and their inputs.

An optional public search term retrieves up to three Wikipedia article results as
background. For a competitive comparison, enter a product or company name. Only
the explicit search term goes to Wikipedia. The full pitch and the debate can stay
on Ollama. Search requires internet access and the panel can continue if it fails.

The debate uses six model turns. Per debate, the server allows eight model attempts
and checks an eight-minute deadline before each turn. Each successful turn is saved
to SQLite, so a partial report can be read later. Use **Continue debate** on the
current page to retry a failed turn while the budget remains. Reports reopened
from **Past sessions** are read-only. The interview and Practice mode are also available.

To carry v4 history into a native v5 installation, stop both versions and copy your
v4 `sessions.sqlite3` into the v5 folder before opening v5 for the first time.

## Voice and review

Choose English, Hindi, or Telugu. The panel speaks one brief question at a time. Each seated 3D character blinks, turns its head, gestures with its hands, and moves its mouth when it speaks.

- **System voices** run with the installed voices for the selected language. Each role gets a different installed voice when enough are available, with separate pitch and speaking rates. Install the language voice in Windows if it is unavailable.
- **Natural voices · OpenAI** uses Marin for Maya (Customer), Coral for Leah (Builder), and Cedar for Arjun (Developer). It works with Practice, Ollama, or Online AI questions. It requires an OpenAI API key, sends the question text to OpenAI, and can incur API charges. The animated mouth responds to the played audio volume when the browser makes it available.
- **Replay question** repeats the current question. **Speak answer** transcribes using your browser’s speech service, which may be online. Review the transcript before sending. **Conversation mode** opens the microphone after the question finishes where browser permissions allow.

## Questions, closing discussion, and saved sessions

- Each of the six criteria starts with one question. The panel asks follow-ups
  when your answer leaves a gap, with up to two follow-ups per criterion and
  twelve questions per session, including any reopened points.
- In **Local AI** or **Online AI**, select **Start closing discussion** on the scorecard.
  Customer, Builder, and Developer take one turn each. Each receives the previous
  remarks and the Chair receives all three before writing a verdict. The rubric
  score still measures the answers you gave. Practice uses its rule-based
  scorecard and does not call a model for a closing discussion.
- **Past sessions** lists recent reports with dated scores and lets you reopen
  a report after a refresh. Finished reviews and their transcripts are stored
  locally in SQLite. The native app creates `sessions.sqlite3` in this folder.
  Compose stores it in the `sessions` volume. API keys are excluded from reports.
  Reviews still in progress are held in the page until you finish them.
- **Park this point** leaves the question open. **Finish & view report** saves a
  report and shows scores by role, gaps, next tests, and the transcript. You can
  download it as text or print it as PDF.
- The app filters common prompt-override phrases and recognizable credentials
  in pitches and answers. The filter is heuristic. Provider calls are bounded
  by request size, output tokens, and network timeouts.

## Tests and sharing

Run `py -3.12 -m unittest -v` from the extracted folder on Windows, or
`python3 -m unittest -v` on Linux/macOS. If Node.js is installed, run
`node test_frontend.js` for the frontend state and mocked voice workflow.
The app is intended for trusted localhost use. Keep your session database
private when sharing the project folder.
