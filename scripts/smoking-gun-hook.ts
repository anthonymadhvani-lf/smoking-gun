// Stop hook: plays a revolver sound if the assistant's last turn says "smoking gun".
// Input (stdin): { session_id, transcript_path, hook_event_name, stop_hook_active }

const input = await Bun.stdin.text();

let transcriptPath: string | undefined;
try {
  transcriptPath = JSON.parse(input).transcript_path;
} catch {
  process.exit(0);
}
if (!transcriptPath) process.exit(0);

// Walk backwards through the transcript, gathering assistant text from the
// final turn. Stop at the last real user message — tool results also have
// type "user" but carry tool_result content blocks instead of text.
async function lastTurnMatches(): Promise<boolean> {
  const file = Bun.file(transcriptPath!);
  if (!(await file.exists())) return false;
  const lines = (await file.text()).split("\n").filter((l) => l.trim() !== "");

  let turnText = "";
  for (let i = lines.length - 1; i >= 0; i--) {
    let entry: any;
    try {
      entry = JSON.parse(lines[i]);
    } catch {
      continue;
    }

    if (entry.type === "assistant") {
      const content = entry.message?.content;
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block.type === "text" && typeof block.text === "string") {
            turnText += block.text + "\n";
          }
        }
      }
    } else if (entry.type === "user") {
      const content = entry.message?.content;
      const isRealUserMessage =
        typeof content === "string" ||
        (Array.isArray(content) && content.some((b: any) => b.type === "text"));
      if (isRealUserMessage) break;
    }
  }

  return /smoking\s+gun/i.test(turnText);
}

// The final assistant message can land in the transcript slightly after the
// Stop hook fires — re-read once before concluding there's no match.
let attempt = 1;
let matched = await lastTurnMatches();
if (!matched) {
  await Bun.sleep(400);
  attempt = 2;
  matched = await lastTurnMatches();
}

await Bun.write(
  "/tmp/smoking-gun-last.log",
  `${new Date().toISOString()} match=${matched} attempt=${attempt}\n`,
);

if (matched) {
  const spin = new URL("../sounds/revolver-spin.mp3", import.meta.url).pathname;
  const shot = new URL("../sounds/gunshot.mp3", import.meta.url).pathname;
  // Detached shell so the spin → shot sequence outlives this hook process.
  const proc = Bun.spawn(["sh", "-c", `afplay "${spin}"; afplay "${shot}"`], {
    stdout: "ignore",
    stderr: "ignore",
  });
  proc.unref();
}

process.exit(0);
