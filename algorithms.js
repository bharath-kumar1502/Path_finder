/**
 * Min-Heap based Priority Queue for pathfinding algorithms.
 */
class PriorityQueue {
  constructor() {
    this.heap = [];
  }

  parent(i) { return Math.floor((i - 1) / 2); }
  leftChild(i) { return 2 * i + 1; }
  rightChild(i) { return 2 * i + 2; }

  swap(i, j) {
    const temp = this.heap[i];
    this.heap[i] = this.heap[j];
    this.heap[j] = temp;
  }

  insert(node, priority) {
    this.heap.push({ node, priority });
    this.upHeap(this.heap.length - 1);
  }

  upHeap(i) {
    while (i > 0 && this.heap[i].priority < this.heap[this.parent(i)].priority) {
      this.swap(i, this.parent(i));
      i = this.parent(i);
    }
  }

  extractMin() {
    if (this.isEmpty()) return null;
    const min = this.heap[0];
    const end = this.heap.pop();
    if (this.heap.length > 0) {
      this.heap[0] = end;
      this.downHeap(0);
    }
    return min;
  }

  downHeap(i) {
    let smallest = i;
    const left = this.leftChild(i);
    const right = this.rightChild(i);
    const size = this.heap.length;

    if (left < size && this.heap[left].priority < this.heap[smallest].priority) {
      smallest = left;
    }
    if (right < size && this.heap[right].priority < this.heap[smallest].priority) {
      smallest = right;
    }
    if (smallest !== i) {
      this.swap(i, smallest);
      this.downHeap(smallest);
    }
  }

  isEmpty() {
    return this.heap.length === 0;
  }

  contains(node) {
    return this.heap.some(item => item.node === node);
  }

  decreasePriority(node, newPriority) {
    const idx = this.heap.findIndex(item => item.node === node);
    if (idx !== -1) {
      if (newPriority < this.heap[idx].priority) {
        this.heap[idx].priority = newPriority;
        this.upHeap(idx);
      }
    }
  }

  getItems() {
    // Returns a copy of the elements sorted by priority for UI display
    return [...this.heap]
      .sort((a, b) => a.priority - b.priority)
      .map(item => ({
        row: item.node.row,
        col: item.node.col,
        cost: item.priority
      }));
  }
}

/**
 * Reconstructs path from end node to start node using parent references.
 */
function reconstructPath(endNode) {
  const path = [];
  let curr = endNode;
  while (curr !== null) {
    path.push(curr);
    curr = curr.parent;
  }
  return path.reverse();
}

/**
 * Returns traversable neighbors for a given grid cell (4-directional).
 */
function getNeighbors(grid, node) {
  const neighbors = [];
  const { row, col } = node;
  const numRows = grid.length;
  const numCols = grid[0].length;

  // 4 directions: Up, Right, Down, Left
  const dirs = [
    { r: -1, c: 0 },
    { r: 0, c: 1 },
    { r: 1, c: 0 },
    { r: 0, c: -1 }
  ];

  for (const dir of dirs) {
    const nRow = row + dir.r;
    const nCol = col + dir.c;
    if (nRow >= 0 && nRow < numRows && nCol >= 0 && nCol < numCols) {
      const neighbor = grid[nRow][nCol];
      if (!neighbor.isWall) {
        neighbors.push(neighbor);
      }
    }
  }

  return neighbors;
}

/**
 * Dijkstra's Algorithm Generator
 * Yields current state at each step to allow side-by-side animation:
 * - visited: Node just explored
 * - queue: Current queue items
 * - finished: boolean
 * - success: boolean
 * - path: Array of nodes (if success)
 */
function* dijkstraGenerator(grid, startNode, endNode) {
  const pq = new PriorityQueue();
  
  // Initialize grid states
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      grid[r][c].distance = Infinity;
      grid[r][c].parent = null;
      grid[r][c].visited = false;
    }
  }

  startNode.distance = 0;
  pq.insert(startNode, 0);

  let visitedCount = 0;

  while (!pq.isEmpty()) {
    const minNodeObj = pq.extractMin();
    const curr = minNodeObj.node;

    // If already visited, continue
    if (curr.visited) continue;

    curr.visited = true;
    visitedCount++;

    yield {
      type: 'visit',
      node: curr,
      queue: pq.getItems(),
      visitedCount
    };

    if (curr.row === endNode.row && curr.col === endNode.col) {
      const path = reconstructPath(curr);
      yield {
        type: 'success',
        node: curr,
        queue: pq.getItems(),
        visitedCount,
        path
      };
      return;
    }

    const neighbors = getNeighbors(grid, curr);
    for (const neighbor of neighbors) {
      if (neighbor.visited) continue;

      const altDist = curr.distance + neighbor.weight;
      if (altDist < neighbor.distance) {
        neighbor.distance = altDist;
        neighbor.parent = curr;
        
        if (pq.contains(neighbor)) {
          pq.decreasePriority(neighbor, altDist);
        } else {
          pq.insert(neighbor, altDist);
        }
      }
    }

    yield {
      type: 'update-queue',
      queue: pq.getItems(),
      visitedCount
    };
  }

  yield {
    type: 'failure',
    visitedCount,
    path: []
  };
}

/**
 * A* Search Algorithm Generator (using Manhattan Heuristic)
 * Yields current state at each step:
 * - visited: Node just explored
 * - queue: Current queue items
 * - finished: boolean
 * - success: boolean
 * - path: Array of nodes (if success)
 */
function* astarGenerator(grid, startNode, endNode) {
  const pq = new PriorityQueue();
  
  // Manhattan distance heuristic
  const heuristic = (node) => {
    return Math.abs(node.row - endNode.row) + Math.abs(node.col - endNode.col);
  };

  // Initialize grid states
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      grid[r][c].g = Infinity;
      grid[r][c].f = Infinity;
      grid[r][c].parent = null;
      grid[r][c].visited = false;
    }
  }

  startNode.g = 0;
  startNode.f = heuristic(startNode);
  pq.insert(startNode, startNode.f);

  let visitedCount = 0;

  while (!pq.isEmpty()) {
    const minNodeObj = pq.extractMin();
    const curr = minNodeObj.node;

    if (curr.visited) continue;

    curr.visited = true;
    visitedCount++;

    yield {
      type: 'visit',
      node: curr,
      queue: pq.getItems(),
      visitedCount
    };

    if (curr.row === endNode.row && curr.col === endNode.col) {
      const path = reconstructPath(curr);
      yield {
        type: 'success',
        node: curr,
        queue: pq.getItems(),
        visitedCount,
        path
      };
      return;
    }

    const neighbors = getNeighbors(grid, curr);
    for (const neighbor of neighbors) {
      if (neighbor.visited) continue;

      const tentativeG = curr.g + neighbor.weight;
      if (tentativeG < neighbor.g) {
        neighbor.g = tentativeG;
        neighbor.f = tentativeG + heuristic(neighbor);
        neighbor.parent = curr;

        if (pq.contains(neighbor)) {
          pq.decreasePriority(neighbor, neighbor.f);
        } else {
          pq.insert(neighbor, neighbor.f);
        }
      }
    }

    yield {
      type: 'update-queue',
      queue: pq.getItems(),
      visitedCount
    };
  }

  yield {
    type: 'failure',
    visitedCount,
    path: []
  };
}
