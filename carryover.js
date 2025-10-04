// carryover.js — exact-match, robust arg handling, debug optional
// Usage:
//   <%* tR += await tp.user.carryover("🌞 Top Task", { dailyFolder: "Daily", dateFmt: "YYYY-MM-DD", maxLookback: 30, debug: true }) %>

function escapeRegex(s){ return String(s).replace(/[.*+?^${}()|[\]\\]/g,"\\$&"); }

// ---- Debug helpers ----
function mkLogger(label){
  const lbl = String(label ?? "carryover");
  const lines = [];
  const log = (...args) => {
    const msg = args.map(a => (typeof a === "string" ? a : JSON.stringify(a))).join(" ");
    lines.push(msg);
    try { console.log(`[carryover:${lbl}]`, ...args); } catch(_) {}
  };
  const dumpCallout = () => lines.length
    ? `\n> [!info] carryover debug (${lbl})\n` + lines.map(l => `> ${l}`).join("\n") + "\n"
    : "";
  return { log, dumpCallout };
}

// Only checkbox tasks (ignore plain bullets)
function isTaskLine(line){ return /^[ \t]*[-*] \[( |x|X)\] /.test(line); }

// Parse a checkbox task line; ignore empty-text tasks
function parseTask(line){
  const m = line.match(/^([ \t]*)([-*]) \[( |x|X)\] (.*)$/);
  if(!m) return null;
  const text = (m[4] ?? "").trim();
  if(text.length === 0) return null;
  return {
    indentStr: m[1] ?? "",
    indent: (m[1] ?? "").length,
    bullet: m[2],
    checked: (m[3].toLowerCase() === "x"),
    text,
    children: [],
  };
}

function buildTree(lines, log){
  const roots = [], stack = [];
  let seen = 0, kept = 0;
  for(let i=0;i<lines.length;i++){
    const raw = lines[i];
    if(!isTaskLine(raw)) continue;
    seen++;
    const node = parseTask(raw);
    if(!node){ log?.(`skip empty/malformed task on line ${i+1}`); continue; }
    kept++;
    while(stack.length && stack[stack.length-1].indent >= node.indent) stack.pop();
    (stack.length ? stack[stack.length-1].children : roots).push(node);
    stack.push(node);
  }
  log?.(`buildTree: taskLinesSeen=${seen}, parsedNonEmpty=${kept}, roots=${roots.length}`);
  return roots;
}

// Keep node if it's unchecked OR any descendant is kept; render kept nodes as unchecked
function pruneAndRender(nodes, log){
  const keep = new Map();
  function decide(n){
    let childKept = false;
    for(const c of n.children){ if(decide(c)) childKept = true; }
    const keepSelf = (!n.checked) || childKept;
    keep.set(n, keepSelf);
    return keepSelf;
  }
  function emit(n, out){
    out.push(`${n.indentStr}${n.bullet} [ ] ${n.text}`);
    for(const c of n.children) if(keep.get(c)) emit(c, out);
  }
  for(const n of nodes) decide(n);
  const out = [];
  let keptRoots = 0;
  for(const n of nodes){ if(keep.get(n)){ keptRoots++; emit(n, out); } }
  log?.(`pruneAndRender: keptRoots=${keptRoots}, outputLines=${out.length}`);
  return out;
}

// Find most recent prior daily (uses moment if available)
async function readMostRecent(opts, log){
  const { dailyFolder="Daily", dateFmt="YYYY-MM-DD", maxLookback=30 } = opts || {};
  const hasMoment = (typeof moment !== "undefined");
  log?.(`readMostRecent: folder="${dailyFolder}" fmt="${dateFmt}" lookback=${maxLookback} moment=${hasMoment}`);
  for(let k=1;k<=maxLookback;k++){
    const name = hasMoment
      ? moment().subtract(k, "days").format(dateFmt)
      : (() => { const d = new Date(Date.now() - k*86400000);
                 const pad = n => String(n).padStart(2,"0");
                 return dateFmt==="YYYY-MM-DD"
                   ? `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`
                   : d.toISOString().slice(0,10); })();
    const path = `${dailyFolder}/${name}.md`;
    const file = app.vault.getAbstractFileByPath(path);
    log?.(`  try k=${k}: ${path} -> ${file ? "FOUND" : "missing"}`);
    if(file){
      const content = await app.vault.read(file);
      log?.(`  opened ${path}, length=${content.length}`);
      return { content, path };
    }
  }
  return { content: null, path: null };
}

// Accept any heading level; exact match on heading text; CRLF-safe.
// Stops at next heading with level <= current.
function extractSection(content, sectionName){
  const lines = content.split(/\r?\n/);
  const headingRe = new RegExp(`^(#{1,6})[ \t]+${escapeRegex(sectionName)}[ \t]*$`); // exact text
  let startIdx = -1, level = 0;

  // find the heading line
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(headingRe);
    if (m) { startIdx = i; level = m[1].length; break; }
  }
  if (startIdx === -1) return null;

  // collect until next heading of same or higher rank
  let endIdx = lines.length;
  const anyHeading = /^(#{1,6})[ \t]+.+$/;
  for (let i = startIdx + 1; i < lines.length; i++) {
    const m = lines[i].match(anyHeading);
    if (m && m[1].length <= level) { endIdx = i; break; }
  }

  // join the body (exclude the heading line itself)
  return lines.slice(startIdx + 1, endIdx).join("\n");
}


module.exports = async (sectionName, opts) => {
  // Robust argument normalization
  opts = opts || {};
  const debug = opts.debug === true;
  const { log, dumpCallout } = mkLogger(sectionName || "section");

  try{
    log("start", { sectionName, opts });
    sectionName = sectionName.trim();
    if(!sectionName){
      const out = "- [ ] \n";
      return debug ? (out + dumpCallout()) : out;
    }

    const { content, path } = await readMostRecent(opts, log);
    if(!content){
      const out = "- [ ] \n";
      log("no prior daily found");
      return debug ? (out + dumpCallout()) : out;
    }
    log("using prior note:", path);

    const block = extractSection(content, sectionName, log);
    if(block == null){
      const out = "- [ ] \n";
      log("section missing in prior note");
      return debug ? (out + dumpCallout()) : out;
    }

    const lines = block.split(/\r?\n/);
    log(`block lines: ${lines.length}`);

    const tree = buildTree(lines, log);
    const outArr = pruneAndRender(tree, log);

    const out = outArr.length ? outArr.join("\n") : "- [ ] \n";
    log(`final outputLines=${outArr.length} (placeholder=${outArr.length===0})`);
    return debug ? (out + dumpCallout()) : out;

  }catch(e){
    const msg = `> carryover error: ${(e && e.message) || String(e)}`;
    log("ERROR:", msg);
    return debug ? (msg + dumpCallout()) : msg;
  }
};

