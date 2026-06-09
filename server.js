const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(__dirname));

// Ensure data folder and file exists
const DATA_DIR = path.join(__dirname, 'data');
const MAZES_FILE = path.join(DATA_DIR, 'mazes.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR);
}
if (!fs.existsSync(MAZES_FILE)) {
  fs.writeFileSync(MAZES_FILE, JSON.stringify({}));
}

/**
 * Generate a unique 6-character sharing code
 */
function generateId() {
  return Math.random().toString(36).substring(2, 8);
}

/**
 * Helper to parse coords
 */
const toIndex = (r, c) => r * 20 + c;

/**
 * Endpoint 1: Save Layout
 */
app.post('/api/mazes', (req, res) => {
  try {
    const { startNodePos, endNodePos, walls, weights, weightMode } = req.body;
    if (!startNodePos || !endNodePos) {
      return res.status(400).json({ error: 'Missing start or end coordinates.' });
    }

    const id = generateId();
    const layouts = JSON.parse(fs.readFileSync(MAZES_FILE, 'utf8'));
    
    layouts[id] = {
      startNodePos,
      endNodePos,
      walls: walls || [],
      weights: weights || {},
      weightMode: weightMode || 'uniform',
      createdAt: new Date().toISOString()
    };

    fs.writeFileSync(MAZES_FILE, JSON.stringify(layouts, null, 2));
    res.json({ success: true, id });
  } catch (error) {
    console.error('Save error:', error);
    res.status(500).json({ error: 'Failed to save layout.' });
  }
});

/**
 * Endpoint 2: Load Layout
 */
app.get('/api/mazes/:id', (req, res) => {
  try {
    const { id } = req.params;
    const layouts = JSON.parse(fs.readFileSync(MAZES_FILE, 'utf8'));
    
    if (!layouts[id]) {
      return res.status(404).json({ error: 'Layout not found.' });
    }

    res.json(layouts[id]);
  } catch (error) {
    console.error('Load error:', error);
    res.status(500).json({ error: 'Failed to load layout.' });
  }
});

/**
 * Endpoint 3: Export Graph Data
 */
app.post('/api/export', (req, res) => {
  try {
    const { walls, weights, format } = req.body;
    const rows = 20;
    const cols = 20;
    const totalNodes = rows * cols;

    // Helper checking if a cell is a wall
    const isWall = (r, c) => {
      if (!walls) return false;
      return walls.some(w => w.row === r && w.col === c);
    };

    // Helper getting cell weight
    const getWeight = (r, c) => {
      if (!weights) return 1;
      const key = `${r},${c}`;
      return weights[key] || 1;
    };

    // Get 4-way neighbors
    const getNeighbors = (r, c) => {
      const neighbors = [];
      const dirs = [
        { r: -1, c: 0 },
        { r: 0, c: 1 },
        { r: 1, c: 0 },
        { r: 0, c: -1 }
      ];
      for (const d of dirs) {
        const nr = r + d.r;
        const nc = c + d.c;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !isWall(nr, nc)) {
          neighbors.push({ r: nr, c: nc, weight: getWeight(nr, nc) });
        }
      }
      return neighbors;
    };

    if (format === 'csv') {
      // Adjacency Matrix
      let csvContent = '';
      
      // Header row
      const headers = [];
      for (let i = 0; i < totalNodes; i++) {
        headers.push(`Node_${i}`);
      }
      csvContent += headers.join(',') + '\n';

      for (let i = 0; i < totalNodes; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const rowValues = new Array(totalNodes).fill(0);

        if (!isWall(r, c)) {
          const neighbors = getNeighbors(r, c);
          for (const n of neighbors) {
            const j = toIndex(n.r, n.c);
            rowValues[j] = n.weight;
          }
        }
        csvContent += rowValues.join(',') + '\n';
      }

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=adjacency_matrix.csv');
      return res.send(csvContent);
      
    } else if (format === 'json') {
      // Adjacency List (JSON)
      const adjList = {};
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (isWall(r, c)) continue;
          const key = `(${r},${c})`;
          adjList[key] = getNeighbors(r, c).map(n => ({
            node: `(${n.r},${n.c})`,
            weight: n.weight
          }));
        }
      }

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename=adjacency_list.json');
      return res.json(adjList);

    } else if (format === 'dot') {
      // Graphviz DOT Format
      let dotContent = 'digraph PathfindingGrid {\n';
      dotContent += '  rankdir=LR;\n';
      dotContent += '  node [shape=square, style=filled, fillcolor="#f1f5f9", fontname="monospace", fontsize=8, width=0.4];\n\n';

      // Declare vertices
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (isWall(r, c)) {
            dotContent += `  "N_${r}_${c}" [fillcolor="#94a3b8", label="WALL", color="#64748b"];\n`;
          } else {
            const w = getWeight(r, c);
            dotContent += `  "N_${r}_${c}" [label="(${r},${c})\\nW:${w}"];\n`;
          }
        }
      }
      dotContent += '\n';

      // Declare edges
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (isWall(r, c)) continue;
          const neighbors = getNeighbors(r, c);
          for (const n of neighbors) {
            dotContent += `  "N_${r}_${c}" -> "N_${n.r}_${n.c}" [label="${n.weight}", fontsize=7];\n`;
          }
        }
      }
      dotContent += '}\n';

      res.setHeader('Content-Type', 'text/plain');
      res.setHeader('Content-Disposition', 'attachment; filename=graph_structure.dot');
      return res.send(dotContent);
    }

    res.status(400).json({ error: 'Unsupported export format.' });
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Failed to export graph data.' });
  }
});

/**
 * Endpoint 4: Search Complexity Analysis
 * Runs Dijkstra and A* synchronously on the server, recording real complexity stats:
 * - Visited node count
 * - Peak Priority Queue size
 * - Edge relaxation counts
 * - Heuristic accuracy along A* path
 */
app.post('/api/analyze', (req, res) => {
  try {
    const { startNodePos, endNodePos, walls, weights } = req.body;
    if (!startNodePos || !endNodePos) {
      return res.status(400).json({ error: 'Missing start or end node positions.' });
    }

    const rows = 20;
    const cols = 20;

    // Helper checking walls
    const isWall = (r, c) => {
      if (!walls) return false;
      return walls.some(w => w.row === r && w.col === c);
    };

    // Helper getting weights
    const getWeight = (r, c) => {
      if (!weights) return 1;
      const key = `${r},${c}`;
      return weights[key] || 1;
    };

    const getNeighbors = (r, c) => {
      const neighbors = [];
      const dirs = [{ r: -1, c: 0 }, { r: 0, c: 1 }, { r: 1, c: 0 }, { r: 0, c: -1 }];
      for (const d of dirs) {
        const nr = r + d.r;
        const nc = c + d.c;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !isWall(nr, nc)) {
          neighbors.push({ row: nr, col: nc, weight: getWeight(nr, nc) });
        }
      }
      return neighbors;
    };

    // --- Standard Min-Heap for server execution ---
    class ServerHeap {
      constructor() { this.data = []; }
      insert(node, priority) {
        this.data.push({ node, priority });
        this.up(this.data.length - 1);
      }
      up(i) {
        while (i > 0) {
          const p = Math.floor((i - 1) / 2);
          if (this.data[i].priority >= this.data[p].priority) break;
          const tmp = this.data[i]; this.data[i] = this.data[p]; this.data[p] = tmp;
          i = p;
        }
      }
      extract() {
        if (this.data.length === 0) return null;
        const min = this.data[0];
        const last = this.data.pop();
        if (this.data.length > 0) {
          this.data[0] = last;
          this.down(0);
        }
        return min;
      }
      down(i) {
        const len = this.data.length;
        while (2 * i + 1 < len) {
          let left = 2 * i + 1;
          let right = 2 * i + 2;
          let small = left;
          if (right < len && this.data[right].priority < this.data[left].priority) {
            small = right;
          }
          if (this.data[i].priority <= this.data[small].priority) break;
          const tmp = this.data[i]; this.data[i] = this.data[small]; this.data[small] = tmp;
          i = small;
        }
      }
      decrease(node, prio) {
        const idx = this.data.findIndex(d => d.node.row === node.row && d.node.col === node.col);
        if (idx !== -1 && prio < this.data[idx].priority) {
          this.data[idx].priority = prio;
          this.up(idx);
        }
      }
      contains(node) {
        return this.data.some(d => d.node.row === node.row && d.node.col === node.col);
      }
      size() { return this.data.length; }
    }

    // --- Dijkstra analysis ---
    const runDijkstra = () => {
      const heap = new ServerHeap();
      const dist = Array.from({ length: rows }, () => new Array(cols).fill(Infinity));
      const visited = Array.from({ length: rows }, () => new Array(cols).fill(false));
      const parent = Array.from({ length: rows }, () => new Array(cols).fill(null));

      dist[startNodePos.row][startNodePos.col] = 0;
      heap.insert({ row: startNodePos.row, col: startNodePos.col }, 0);

      let peakQueueSize = 0;
      let edgeRelaxations = 0;
      let nodesVisited = 0;
      let pathCost = 0;
      let success = false;

      while (heap.size() > 0) {
        peakQueueSize = Math.max(peakQueueSize, heap.size());
        const { node } = heap.extract();
        const { row, col } = node;

        if (visited[row][col]) continue;
        visited[row][col] = true;
        nodesVisited++;

        if (row === endNodePos.row && col === endNodePos.col) {
          success = true;
          pathCost = dist[row][col];
          break;
        }

        const neighbors = getNeighbors(row, col);
        for (const n of neighbors) {
          if (visited[n.row][n.col]) continue;
          const alt = dist[row][col] + n.weight;
          if (alt < dist[n.row][n.col]) {
            dist[n.row][n.col] = alt;
            parent[n.row][n.col] = { row, col };
            edgeRelaxations++;
            if (heap.contains(n)) {
              heap.decrease(n, alt);
            } else {
              heap.insert(n, alt);
            }
          }
        }
      }

      return { nodesVisited, peakQueueSize, edgeRelaxations, pathCost, success };
    };

    // --- A* analysis ---
    const runAStar = () => {
      const heap = new ServerHeap();
      const g = Array.from({ length: rows }, () => new Array(cols).fill(Infinity));
      const f = Array.from({ length: rows }, () => new Array(cols).fill(Infinity));
      const visited = Array.from({ length: rows }, () => new Array(cols).fill(false));
      const parent = Array.from({ length: rows }, () => new Array(cols).fill(null));

      const heuristic = (r, c) => Math.abs(r - endNodePos.row) + Math.abs(c - endNodePos.col);

      g[startNodePos.row][startNodePos.col] = 0;
      f[startNodePos.row][startNodePos.col] = heuristic(startNodePos.row, startNodePos.col);
      heap.insert({ row: startNodePos.row, col: startNodePos.col }, f[startNodePos.row][startNodePos.col]);

      let peakQueueSize = 0;
      let edgeRelaxations = 0;
      let nodesVisited = 0;
      let pathCost = 0;
      let success = false;

      while (heap.size() > 0) {
        peakQueueSize = Math.max(peakQueueSize, heap.size());
        const { node } = heap.extract();
        const { row, col } = node;

        if (visited[row][col]) continue;
        visited[row][col] = true;
        nodesVisited++;

        if (row === endNodePos.row && col === endNodePos.col) {
          success = true;
          pathCost = g[row][col];
          break;
        }

        const neighbors = getNeighbors(row, col);
        for (const n of neighbors) {
          if (visited[n.row][n.col]) continue;
          const tentativeG = g[row][col] + n.weight;
          if (tentativeG < g[n.row][n.col]) {
            g[n.row][n.col] = tentativeG;
            f[n.row][n.col] = tentativeG + heuristic(n.row, n.col);
            parent[n.row][n.col] = { row, col };
            edgeRelaxations++;
            if (heap.contains(n)) {
              heap.decrease(n, f[n.row][n.col]);
            } else {
              heap.insert(n, f[n.row][n.col]);
            }
          }
        }
      }

      // Reconstruct path to compute heuristic accuracy
      let path = [];
      if (success) {
        let curr = { row: endNodePos.row, col: endNodePos.col };
        while (curr !== null) {
          path.push(curr);
          curr = parent[curr.row][curr.col];
        }
        path.reverse();
      }

      // Heuristic accuracy = absolute deviation of h(n) from actual remaining cost d(n, target)
      let heuristicDeviationsSum = 0;
      let pathNodesEvaluated = 0;

      if (success && path.length > 1) {
        for (let idx = 0; idx < path.length - 1; idx++) {
          const node = path[idx];
          const actualRemainingCost = pathCost - g[node.row][node.col];
          const hVal = heuristic(node.row, node.col);
          heuristicDeviationsSum += Math.abs(hVal - actualRemainingCost);
          pathNodesEvaluated++;
        }
      }

      const averageHeuristicDeviation = pathNodesEvaluated > 0 
        ? heuristicDeviationsSum / pathNodesEvaluated 
        : 0;

      return { 
        nodesVisited, 
        peakQueueSize, 
        edgeRelaxations, 
        pathCost, 
        success, 
        averageHeuristicDeviation 
      };
    };

    const dijkstraStats = runDijkstra();
    const astarStats = runAStar();

    res.json({
      success: true,
      metrics: {
        dijkstra: {
          visited: dijkstraStats.nodesVisited,
          peakQueue: dijkstraStats.peakQueueSize,
          relaxations: dijkstraStats.edgeRelaxations,
          pathCost: dijkstraStats.success ? dijkstraStats.pathCost : 'No Path'
        },
        astar: {
          visited: astarStats.nodesVisited,
          peakQueue: astarStats.peakQueueSize,
          relaxations: astarStats.edgeRelaxations,
          pathCost: astarStats.success ? astarStats.pathCost : 'No Path',
          avgHeuristicDeviation: astarStats.success ? parseFloat(astarStats.averageHeuristicDeviation.toFixed(2)) : 0
        }
      }
    });
  } catch (error) {
    console.error('Analysis error:', error);
    res.status(500).json({ error: 'Failed to run graph algorithm analysis.' });
  }
});

if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => {
    console.log(`AdaPath premium backend server running on http://localhost:${PORT}`);
  });
}
module.exports = app;
