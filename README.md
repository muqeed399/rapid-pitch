# Rapid Pitch

![Rapid Pitch project poster showing Maya, Leah and Arjun in the app's animated reviewer panel](rapid-pitch-poster.png)

## Quick start

1. **Download the project.** Select **Code → Download ZIP** on GitHub, then extract the ZIP.
2. **Start Rapid Pitch.** Install Python 3.12, open a terminal in the extracted folder containing `app.py`, and run the command for your system.

   **Windows PowerShell**

   ```powershell
   py -3.12 app.py
   ```

   **macOS or Linux**

   ```sh
   python3 app.py
   ```

3. **Open the app.** Keep the terminal running and visit [http://127.0.0.1:8765](http://127.0.0.1:8765).
4. **Try your first review.** Describe your idea in one or two sentences, select **Practice · no setup**, and click **Start Review**. Practice mode works without a model or an API key.

## What is Rapid Pitch?

Rapid Pitch is a localhost app for rehearsing a startup or project pitch. Three animated reviewers ask short questions, follow up on gaps in your answers, and help you decide what to test next.

| Reviewer | What they ask about |
| --- | --- |
| **Maya · Customer** | Who needs your idea, what problem it solves, and why someone would use it |
| **Leah · Builder** | What you can build first and how you would test it with real users |
| **Arjun · Developer** | How the software works and what could make it fail |

The app supports English, Hindi, and Telugu, with spoken questions and optional voice answers. Finish an interview to see a rubric score, questions you left open, and a transcript. Completed reviews are saved locally and can be reopened from **Past sessions**.

## How to use it

1. Enter an idea such as “I’m building a tool that compresses AI models so they can run on small devices.” You can also click **Use product-review example**.
2. Choose a review language and a question mode from the table below.
3. Click **Start Review**. Type an answer or select **Speak answer**. Check the transcript before clicking **Send answer**.
4. Select **Finish & view report** to see your scorecard and suggested next tests. You can download the transcript as text or print the report as a PDF.

| Mode | Setup |
| --- | --- |
| **Practice · no setup** | Preset questions and rule-based scoring. English answers work best with the Practice scorer. |
| **Local AI · Ollama** | Start Ollama, select an installed model, and click **Test Ollama model**. |
| **Online AI · OpenAI API key** | Select a model your API project can access, enter your key in the app, and click **Test OpenAI connection**. Submitted pitches and answers are sent to OpenAI, and API charges may apply. |

### Connect your Ollama model

Run `ollama list` and look for `qwen2.5-coder:7b`. If it’s missing, download it with `ollama pull qwen2.5-coder:7b`. In Rapid Pitch, select **Local AI · Ollama**, choose `qwen2.5-coder:7b`, and click **Test Ollama model** before starting the review. You can select a different installed model in the Ollama model menu.

### Run a panel debate

Enter your pitch, select **Local AI** or **Online AI**, and click **Run Panel Debate**. Maya, Leah, and Arjun give independent assessments. Two reviewers then challenge and respond to each other, and a Chair turns the exchange into a verdict and one measurable next test. After a regular AI interview, you can also start a closing discussion from the scorecard.

Add pricing, costs, or market-size assumptions if you want the debate to consider unit margin, break-even volume, or estimated annual market revenue. These calculations use the numbers you enter. The optional Wikipedia search sends only the search term and provides background for the discussion.

### Choose how the panel speaks

**System voices** use the voices available to your browser and device. Voice availability varies by language. **Natural voices · OpenAI** sends question text to OpenAI and uses a separate API key. The browser's **Speak answer** feature may use an online speech service, including when Ollama generates the questions.

## Other ways to install

Clone the repository instead of downloading a ZIP.

```sh
git clone https://github.com/muqeed399/rapid-pitch.git
cd rapid-pitch
```

To run the app in Docker, start Docker Desktop or Docker Engine with Compose, then run this command from the project folder.

```sh
docker compose up --build
```

Visit [http://127.0.0.1:8765](http://127.0.0.1:8765). If a native copy is already running on port 8765, stop it first. Docker looks for Ollama on the host at `http://host.docker.internal:11434`. If needed, set `RAPID_PITCH_OLLAMA` to an address reachable from the container.

## Development

The app uses Python’s standard library, SQLite, and vanilla JavaScript. Run the existing checks from the repository root.

```sh
python -m unittest -v
node test_frontend.js
```

On Windows use `py -3.12 -m unittest -v` if `python` points to another version. Native installs store completed sessions in `sessions.sqlite3` beside `app.py`. Docker stores them in the `sessions` volume. Keep your session database and API keys out of commits.
