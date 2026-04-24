const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ─── Identity ────────────────────────────────────────────────────────────────
const USER_ID = "arunbalaji_05022006";
const EMAIL_ID = "ap7390@srmist.edu.in";
const COLLEGE_ROLL = "RA2311003010283";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Validates a single edge string.
 * Must be exactly "X->Y" where X and Y are single uppercase A-Z letters, X !== Y.
 * Returns { valid: boolean, parent?: string, child?: string }
 */
function parseEdge(raw) {
  if (typeof raw !== "string") return { valid: false };
  const trimmed = raw.trim();
  // Must match exactly: single uppercase letter, "->", single uppercase letter
  const m = /^([A-Z])->([A-Z])$/.exec(trimmed);
  if (!m) return { valid: false };
  const [, parent, child] = m;
  if (parent === child) return { valid: false }; // self-loop
  return { valid: true, parent, child };
}

/**
 * Given a set of edges (parent→child), find all connected components using
 * Union-Find, then for each component determine root, build tree, detect cycles.
 */
function buildHierarchies(edges) {
  // Collect all nodes
  const nodeSet = new Set();
  for (const { parent, child } of edges) {
    nodeSet.add(parent);
    nodeSet.add(child);
  }

  // ── Union-Find to group connected components ──
  const parentMap = {};
  const rank = {};
  for (const n of nodeSet) {
    parentMap[n] = n;
    rank[n] = 0;
  }

  function find(x) {
    while (parentMap[x] !== x) {
      parentMap[x] = parentMap[parentMap[x]];
      x = parentMap[x];
    }
    return x;
  }

  function union(a, b) {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    if (rank[ra] < rank[rb]) parentMap[ra] = rb;
    else if (rank[ra] > rank[rb]) parentMap[rb] = ra;
    else {
      parentMap[rb] = ra;
      rank[ra]++;
    }
  }

  for (const { parent, child } of edges) {
    union(parent, child);
  }

  // Group nodes by component
  const components = {};
  for (const n of nodeSet) {
    const root = find(n);
    if (!components[root]) components[root] = new Set();
    components[root].add(n);
  }

  // For each component, collect its edges
  const componentEdges = {};
  for (const key of Object.keys(components)) {
    componentEdges[key] = [];
  }
  for (const edge of edges) {
    const key = find(edge.parent);
    componentEdges[key].push(edge);
  }

  // ── Process each component ──
  const hierarchies = [];

  for (const [compKey, members] of Object.entries(components)) {
    const compEdgeList = componentEdges[compKey];

    // Track children set and adjacency for this component
    const childSet = new Set();
    const adj = {}; // parent -> [child]
    const parentOf = {}; // child -> first parent

    for (const n of members) {
      adj[n] = [];
    }

    for (const { parent, child } of compEdgeList) {
      // Diamond / multi-parent: first parent wins, subsequent silently discarded
      if (parentOf[child] === undefined) {
        parentOf[child] = parent;
        adj[parent].push(child);
        childSet.add(child);
      }
      // else silently discard (child already has a parent)
    }

    // Determine root candidates: nodes not appearing as a child
    const rootCandidates = [...members].filter((n) => !childSet.has(n));

    let root;
    if (rootCandidates.length > 0) {
      // Pick lexicographically smallest
      rootCandidates.sort();
      root = rootCandidates[0];
    } else {
      // Pure cycle: all nodes appear as children → pick lex smallest
      root = [...members].sort()[0];
    }

    // ── Cycle detection via DFS ──
    const WHITE = 0,
      GRAY = 1,
      BLACK = 2;
    const color = {};
    for (const n of members) color[n] = WHITE;
    let hasCycle = false;

    function dfs(u) {
      color[u] = GRAY;
      for (const v of adj[u]) {
        if (color[v] === GRAY) {
          hasCycle = true;
          return;
        }
        if (color[v] === WHITE) {
          dfs(v);
          if (hasCycle) return;
        }
      }
      color[u] = BLACK;
    }

    // Also check if all nodes are reachable from root; unreachable + back-edges = cycle
    dfs(root);
    // If some nodes still WHITE, there's a cycle (they form a cycle not reachable from root)
    for (const n of members) {
      if (color[n] === WHITE) {
        hasCycle = true;
        break;
      }
    }

    if (hasCycle) {
      hierarchies.push({
        root,
        tree: {},
        has_cycle: true,
      });
    } else {
      // Build nested tree object
      // Expected: { "A": { "B": { "D": {} }, "C": {} } }
      function buildSubtree(node) {
        const children = adj[node] || [];
        children.sort(); // alphabetical order
        const subtree = {};
        for (const c of children) {
          subtree[c] = buildSubtree(c);
        }
        return subtree;
      }

      const tree = {};
      tree[root] = buildSubtree(root);

      // Calculate depth (number of nodes on longest root-to-leaf path)
      function calcDepth(node) {
        const children = adj[node] || [];
        if (children.length === 0) return 1;
        let maxChildDepth = 0;
        for (const c of children) {
          maxChildDepth = Math.max(maxChildDepth, calcDepth(c));
        }
        return 1 + maxChildDepth;
      }

      const depth = calcDepth(root);

      hierarchies.push({ root, tree, depth });
    }
  }

  // Sort hierarchies: non-cyclic first (by depth desc, then root asc), then cyclic (by root asc)
  hierarchies.sort((a, b) => {
    if (a.has_cycle && !b.has_cycle) return 1;
    if (!a.has_cycle && b.has_cycle) return -1;
    if (!a.has_cycle && !b.has_cycle) {
      if (b.depth !== a.depth) return b.depth - a.depth;
      return a.root.localeCompare(b.root);
    }
    return a.root.localeCompare(b.root);
  });

  return hierarchies;
}

// ─── POST /bfhl ──────────────────────────────────────────────────────────────
app.post("/bfhl", (req, res) => {
  try {
    const { data } = req.body;

    if (!Array.isArray(data)) {
      return res.status(400).json({ error: "data must be an array of strings" });
    }

    const invalidEntries = [];
    const edgeSeen = new Set();
    const duplicateEdgesSet = new Set();
    const validEdges = [];

    for (const item of data) {
      const result = parseEdge(item);
      if (!result.valid) {
        invalidEntries.push(typeof item === "string" ? item.trim() || item : String(item));
        continue;
      }

      const edgeKey = `${result.parent}->${result.child}`;

      if (edgeSeen.has(edgeKey)) {
        duplicateEdgesSet.add(edgeKey);
      } else {
        edgeSeen.add(edgeKey);
        validEdges.push({ parent: result.parent, child: result.child });
      }
    }

    const hierarchies = buildHierarchies(validEdges);

    // Summary
    let totalTrees = 0;
    let totalCycles = 0;
    let largestTreeRoot = "";
    let maxDepth = 0;

    for (const h of hierarchies) {
      if (h.has_cycle) {
        totalCycles++;
      } else {
        totalTrees++;
        if (
          h.depth > maxDepth ||
          (h.depth === maxDepth && h.root < largestTreeRoot)
        ) {
          maxDepth = h.depth;
          largestTreeRoot = h.root;
        }
      }
    }

    res.json({
      user_id: USER_ID,
      email_id: EMAIL_ID,
      college_roll_number: COLLEGE_ROLL,
      hierarchies,
      invalid_entries: invalidEntries,
      duplicate_edges: [...duplicateEdgesSet],
      summary: {
        total_trees: totalTrees,
        total_cycles: totalCycles,
        largest_tree_root: largestTreeRoot,
      },
    });
  } catch (err) {
    console.error("Error processing /bfhl:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Fallback to serve frontend
app.get("/{*path}", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

module.exports = app;
