# carryover.js — Carry over unchecked tasks between Obsidian daily notes (Templater)

A tiny, robust helper for Obsidian + Templater that **copies only the unfinished tasks** from the most recent previous daily note into today’s note. It preserves bullet style and indentation (task hierarchy), ignores non-task bullets, and offers optional inline debug logs.

---

## ✨ What it does

* **Exact-match section carryover.** Looks for a specific heading text (any `#` level) in your most recent previous daily note and extracts only that section’s tasks.
* **Task-only.** Processes lines like `- [ ]` / `* [ ]` (checked or unchecked). Plain bullets are ignored.
* **Hierarchy aware.** Indentation builds a tree. A **checked** parent is carried over **only if** it has a descendant that’s being carried; all carried tasks are rendered **unchecked**.
* **CRLF safe.** Works with `\n` and `\r\n`.
* **Self-contained.** Uses `moment` if available (for date formatting), but falls back to vanilla JS dates.
* **Inline debug.** Opt-in debug callout summarizes what happened (what file was found, how many lines parsed, etc.).

---

## ✅ Requirements

* Obsidian
* [Templater](https://github.com/SilentVoid13/Templater) plugin
* Your daily notes live in a known folder and follow a date-based filename pattern (e.g., `Daily/2025-10-04.md`).

---

## 📦 Installation

1. Create (or open) a Templater **user script** directory (e.g., `.obsidian/plugins/templater-obsidian/scripts`).
2. Save the file as `carryover.js` in that directory.
3. Reload Obsidian or the Templater plugin so the script becomes available as `tp.user.carryover`.

> **Note**: The exported signature is
> `module.exports = async (sectionName, opts) => { ... }`
> Call it with the **section name string first**, then the **options object**.

---

## 🚀 Usage (in a template)

```md
## 🌞 Top Task
<%* tR += await tp.user.carryover("🌞 Top Task", {
  dailyFolder: "Daily",
  dateFmt: "YYYY-MM-DD",
  maxLookback: 30,
  debug: true
}) %>
```

Place that block under the matching heading in your **today** note template. When you create today’s daily note:

1. The script searches backwards up to `maxLookback` days for a note at `Daily/YYYY-MM-DD.md`.
2. It finds the section whose **heading text exactly equals** `"🌞 Top Task"` (any `#` level).
3. It carries over only **unchecked tasks**, plus any **checked parents** that have kept descendants, and renders them **unchecked**.

If nothing is found (no prior note, no section, or no carryable tasks), it returns a **single placeholder line**:

```
- [ ] 
```

---

## ⚙️ Options

| Option        | Type    | Default        | Description                                                                                                                                                             |
| ------------- | ------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dailyFolder` | string  | `"Daily"`      | Folder where your daily notes live.                                                                                                                                     |
| `dateFmt`     | string  | `"YYYY-MM-DD"` | Filename date format. If `moment` exists, it’s used to format; otherwise an ISO fallback is used (`YYYY-MM-DD` supported; other formats fall back to ISO `YYYY-MM-DD`). |
| `maxLookback` | number  | `30`           | How many days back to search for a prior daily note.                                                                                                                    |
| `debug`       | boolean | `false`        | If `true`, appends a Markdown callout with step-by-step logs for quick troubleshooting.                                                                                 |

---

## 🧠 How tasks are interpreted

* **Recognized tasks**: lines matching `/^[ \t]*[-*] \[( |x|X)\] /`.
  Examples:

  ```
  - [ ] top level
    - [x] done child
    - [ ] open child
  * [ ] star bullet also works
  ```
* **Ignored**: non-checkbox bullets, empty-text tasks, or malformed lines.
* **Tree building**: indentation creates parent/child structure; parents carried if any kept descendant exists.
* **Rendering**: All carried tasks are output as **unchecked** (`[ ]`), preserving the original bullet (`-` or `*`) and indentation.

---

## 🧩 Section matching rules

* The **heading text must match exactly** (case-sensitive) the `sectionName` you pass, e.g., `"🌞 Top Task"`.
* Any heading level `#`–`######` is accepted.
* The section ends at the next heading of **same or higher** rank.

> Tip: If you changed your heading (e.g., from `"Top Tasks"` to `"🌞 Top Task"`), update the template call accordingly.

---

## 🧪 Examples

### Example Yesterday

```md
## 🌞 Top Task
- [x] Email Alice
- [ ] Draft blog outline
  - [x] Pick topic
  - [ ] Write intro
- [ ] Setup CI
```

### Output Today

```md
- [ ] Draft blog outline
  - [ ] Write intro
- [ ] Setup CI
```

> The checked parent `"Draft blog outline"` would be kept **only if** a child is kept. Since an unchecked child exists, the parent is kept and rendered unchecked.

---

## 🔍 Debugging

Set `debug: true` to get an inline callout at the end of the output:

```
> [!info] carryover debug (🌞 Top Task)
> start {"sectionName":"🌞 Top Task","opts":{"..."}}
> readMostRecent: folder="Daily" fmt="YYYY-MM-DD" lookback=30 moment=true
>   try k=1: Daily/2025-10-03.md -> FOUND
>   opened Daily/2025-10-03.md, length=1234
> using prior note: Daily/2025-10-03.md
> block lines: 42
> buildTree: taskLinesSeen=12, parsedNonEmpty=12, roots=3
> pruneAndRender: keptRoots=2, outputLines=5
> final outputLines=5 (placeholder=false)
```

This helps confirm the file discovered, whether the section was found, and how many tasks were kept.

---

## 🧯 Troubleshooting & FAQs

**Nothing carries over; I only get `- [ ]`.**

* Make sure yesterday’s note exists at `dailyFolder/dateFmt.md`.
* Ensure the section heading **exactly** matches the string you pass. Emojis and spacing must match.
* Confirm there are valid checkbox task lines under that heading.

**I changed the function signature earlier—does this script need anything special?**

* Yes: this module exports `async (sectionName, opts)`. Your Templater call must pass the string **first** and the options **second**, e.g.

  ```md
  <%* tR += await tp.user.carryover("🌞 Top Task", { debug: true }) %>
  ```

**Does it handle Windows newlines?**

* Yes. It splits on `\r?\n`.

**Can it carry over multiple sections at once?**

* Call it once per section you want to carry over.

**Will it preserve `-` vs `*` bullets and indentation?**

* Yes. Both the bullet character and the original indentation are preserved.

**What if a parent is checked but has unchecked children?**

* The parent is kept (so you don’t lose structure) and rendered unchecked.

**Can I use a different date format?**

* If `moment` is available in your vault, it will be used. Otherwise the script supports `YYYY-MM-DD` natively and falls back to ISO `YYYY-MM-DD` for others.

---

## 🧼 Design notes (for the curious)

* **Parsing**: minimal, regex-based for speed and reliability.
* **Tree**: built from indentation; we pop the stack until we find a shallower parent.
* **Pruning**: bottom-up keep decision; any kept descendant keeps ancestors; final render always unchecked for a clean slate.
* **Safety**: try/catch returns a readable `> carryover error: ...` string (and adds logs when `debug` is on).

---

## 📄 License

MIT. Do whatever you like—at your own risk—credit appreciated.

---

## 🗺️ Minimal template starter

```md
# <% tp.date.now("YYYY-MM-DD") %>

## 🌞 Top Task
<%* tR += await tp.user.carryover("🌞 Top Task", { dailyFolder: "Daily", dateFmt: "YYYY-MM-DD", maxLookback: 30 }) %>

## 📚 Reading
<%* tR += await tp.user.carryover("📚 Reading", { dailyFolder: "Daily", dateFmt: "YYYY-MM-DD", maxLookback: 30 }) %>
```

Happy carrying over!
