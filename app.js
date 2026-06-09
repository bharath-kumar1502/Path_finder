const ROWS = 20;
const COLS = 20;

// Grids state represent as 2D Arrays
let dijkstraGrid = [];
let astarGrid = [];

// Start and End nodes default coordinates
let startNodePos = { row: 10, col: 3 };
let endNodePos = { row: 10, col: 16 };

// UI configuration state
let currentWeightMode = 'uniform'; // 'uniform' or 'random'
let isVisualizing = false;

// Drawing states
let isMouseDown = false;
let isDrawingWalls = true;
let draggingStart = false;
let draggingEnd = false;
let lastInteractionNode = null;

// Hover state
let hoveredNode = null;

// Animation references
let dijkstraGen = null;
let astarGen = null;
let animationTimeoutId = null;

// DOM Elements
const gridDijkstraContainer = document.getElementById('grid-dijkstra');
const gridAstarContainer = document.getElementById('grid-astar');
const btnVisualize = document.getElementById('btn-visualize');
const btnReset = document.getElementById('btn-reset');
const btnClearWalls = document.getElementById('btn-clear-walls');
const weightToggle = document.getElementById('weight-toggle');
const speedSlider = document.getElementById('speed-slider');
const speedLabel = document.getElementById('speed-label');
const viewToggle = document.getElementById('view-toggle');
const visualizationArea = document.querySelector('.visualization-area');

const btnSaveLayout = document.getElementById('btn-save-layout');
const shareLinkInput = document.getElementById('share-link-input');
const exportFormatSelect = document.getElementById('export-format-select');
const btnExportGraph = document.getElementById('btn-export-graph');
const btnOpenReport = document.getElementById('btn-open-report');
const reportModal = document.getElementById('report-modal');
const btnCloseModal = document.getElementById('btn-close-modal');



/**
 * Initialize Grids
 */
function init() {
  dijkstraGrid = createGridState();
  astarGrid = createGridState();
  
  buildDOMGrid('dijkstra', gridDijkstraContainer);
  buildDOMGrid('astar', gridAstarContainer);
  
  updateStartEndNodes();
  updateAccessCounts();
  setupEventListeners();
  checkForSharedLayout();
}

/**
 * Checks URL query parameters for a shared layout ID and loads it from the backend.
 */
function checkForSharedLayout() {
  const urlParams = new URLSearchParams(window.location.search);
  const layoutId = urlParams.get('layout');
  if (!layoutId) return;

  fetch(`http://localhost:3000/api/mazes/${layoutId}`)
    .then(res => {
      if (!res.ok) throw new Error('Shared layout not found');
      return res.json();
    })
    .then(data => {
      // 1. Restore positions and weight mode
      startNodePos = data.startNodePos;
      endNodePos = data.endNodePos;
      currentWeightMode = data.weightMode || 'uniform';

      // Update weight toggle UI active state
      weightToggle.querySelector('.active').classList.remove('active');
      const targetOption = weightToggle.querySelector(`[data-value="${currentWeightMode}"]`);
      if (targetOption) targetOption.classList.add('active');

      // 2. Clear current wall/weight states
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          dijkstraGrid[r][c].isWall = false;
          astarGrid[r][c].isWall = false;
          dijkstraGrid[r][c].weight = 1;
          astarGrid[r][c].weight = 1;
          
          const cellD = getCellDOM('dijkstra', r, c);
          const cellA = getCellDOM('astar', r, c);
          cellD.classList.remove('node-wall', 'node-weighted');
          cellA.classList.remove('node-wall', 'node-weighted');
          cellD.removeAttribute('data-weight');
          cellA.removeAttribute('data-weight');
        }
      }

      // 3. Restore wall nodes
      if (data.walls) {
        data.walls.forEach(w => {
          dijkstraGrid[w.row][w.col].isWall = true;
          astarGrid[w.row][w.col].isWall = true;
          
          getCellDOM('dijkstra', w.row, w.col).classList.add('node-wall');
          getCellDOM('astar', w.row, w.col).classList.add('node-wall');
        });
      }

      // 4. Restore weighted nodes
      if (data.weights) {
        for (const key in data.weights) {
          const [r, c] = key.split(',').map(Number);
          const weight = data.weights[key];
          
          dijkstraGrid[r][c].weight = weight;
          astarGrid[r][c].weight = weight;
          
          const cellD = getCellDOM('dijkstra', r, c);
          const cellA = getCellDOM('astar', r, c);
          cellD.classList.add('node-weighted');
          cellA.classList.add('node-weighted');
          cellD.setAttribute('data-weight', weight);
          cellA.setAttribute('data-weight', weight);
        }
      }

      updateStartEndNodes();
      updateAccessCounts();
      
      // Populate share link box with the current loaded link
      shareLinkInput.value = window.location.href;
    })
    .catch(err => {
      console.error('Error fetching shared layout:', err);
    });
}


/**
 * Creates 2D array representation of the grid
 */
function createGridState() {
  const grid = [];
  for (let r = 0; r < ROWS; r++) {
    const row = [];
    for (let c = 0; c < COLS; c++) {
      row.push({
        row: r,
        col: c,
        isStart: false,
        isEnd: false,
        isWall: false,
        weight: 1,
        // Dijkstra specific
        distance: Infinity,
        visited: false,
        // A* specific
        g: Infinity,
        f: Infinity,
        parent: null
      });
    }
    grid.push(row);
  }
  return grid;
}

/**
 * Returns DOM Element ID for a cell
 */
function getCellId(type, r, c) {
  return `cell-${type}-${r}-${c}`;
}

/**
 * Returns DOM Node for a cell
 */
function getCellDOM(type, r, c) {
  return document.getElementById(getCellId(type, r, c));
}

/**
 * Builds the grid divs in the DOM
 */
function buildDOMGrid(type, container) {
  container.innerHTML = '';
  container.style.gridTemplateRows = `repeat(${ROWS}, 1fr)`;
  container.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;
  
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement('div');
      cell.id = getCellId(type, r, c);
      cell.className = 'node';
      cell.dataset.row = r;
      cell.dataset.col = c;
      cell.dataset.gridType = type;
      container.appendChild(cell);
    }
  }
}

/**
 * Update Start and End Nodes in state and DOM
 */
function updateStartEndNodes() {
  // Clear existing start/end positions
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      dijkstraGrid[r][c].isStart = false;
      dijkstraGrid[r][c].isEnd = false;
      astarGrid[r][c].isStart = false;
      astarGrid[r][c].isEnd = false;
      
      const cellD = getCellDOM('dijkstra', r, c);
      const cellA = getCellDOM('astar', r, c);
      cellD.classList.remove('node-start', 'node-end');
      cellA.classList.remove('node-start', 'node-end');
    }
  }
  
  // Set positions in state
  dijkstraGrid[startNodePos.row][startNodePos.col].isStart = true;
  astarGrid[startNodePos.row][startNodePos.col].isStart = true;
  dijkstraGrid[endNodePos.row][endNodePos.col].isEnd = true;
  astarGrid[endNodePos.row][endNodePos.col].isEnd = true;
  
  // Ensure start/end are not walls and weight is 1
  dijkstraGrid[startNodePos.row][startNodePos.col].isWall = false;
  astarGrid[startNodePos.row][startNodePos.col].isWall = false;
  dijkstraGrid[startNodePos.row][startNodePos.col].weight = 1;
  astarGrid[startNodePos.row][startNodePos.col].weight = 1;
  
  dijkstraGrid[endNodePos.row][endNodePos.col].isWall = false;
  astarGrid[endNodePos.row][endNodePos.col].isWall = false;
  dijkstraGrid[endNodePos.row][endNodePos.col].weight = 1;
  astarGrid[endNodePos.row][endNodePos.col].weight = 1;
  
  // Update DOM Classes
  const startCellD = getCellDOM('dijkstra', startNodePos.row, startNodePos.col);
  const startCellA = getCellDOM('astar', startNodePos.row, startNodePos.col);
  startCellD.classList.add('node-start');
  startCellD.classList.remove('node-wall', 'node-weighted');
  startCellD.removeAttribute('data-weight');
  
  startCellA.classList.add('node-start');
  startCellA.classList.remove('node-wall', 'node-weighted');
  startCellA.removeAttribute('data-weight');
  
  const endCellD = getCellDOM('dijkstra', endNodePos.row, endNodePos.col);
  const endCellA = getCellDOM('astar', endNodePos.row, endNodePos.col);
  endCellD.classList.add('node-end');
  endCellD.classList.remove('node-wall', 'node-weighted');
  endCellD.removeAttribute('data-weight');
  
  endCellA.classList.add('node-end');
  endCellA.classList.remove('node-wall', 'node-weighted');
  endCellA.removeAttribute('data-weight');
}

/**
 * Highlights a node and its 4-way adjacent neighbors
 */
function highlightHoveredNeighbors(row, col) {
  // Clear any existing hover highlights
  clearHoverHighlights();
  
  if (row === null || col === null) return;
  
  const types = ['dijkstra', 'astar'];
  types.forEach(type => {
    // Hover center node
    const centerCell = getCellDOM(type, row, col);
    if (centerCell) centerCell.classList.add('node-hovered');
    
    // Neighbor directions (up, right, down, left)
    const dirs = [
      { r: -1, c: 0 },
      { r: 0, c: 1 },
      { r: 1, c: 0 },
      { r: 0, c: -1 }
    ];
    
    dirs.forEach(dir => {
      const nr = row + dir.r;
      const nc = col + dir.c;
      if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
        const neighborCell = getCellDOM(type, nr, nc);
        if (neighborCell) neighborCell.classList.add('node-neighbor');
      }
    });
  });
  
  // Update sidebar info
  updateHoverInspector(row, col);
}

/**
 * Clears hover/neighbor classes from all DOM cells
 */
function clearHoverHighlights() {
  const cells = document.querySelectorAll('.node-hovered, .node-neighbor');
  cells.forEach(cell => {
    cell.classList.remove('node-hovered', 'node-neighbor');
  });
  updateHoverInspector(null, null);
}

/**
 * Populates Hover Inspector Card
 */
function updateHoverInspector(row, col) {
  const coordsLabel = document.getElementById('hover-coords');
  const listContainer = document.getElementById('hover-adjacency-list');
  
  if (row === null || col === null) {
    coordsLabel.textContent = 'Hover over a grid node';
    listContainer.innerHTML = '';
    return;
  }
  
  coordsLabel.textContent = `Hovered Node: (${row}, ${col})`;
  listContainer.innerHTML = '';
  
  const dirs = [
    { name: 'Up', r: -1, c: 0 },
    { name: 'Right', r: 0, c: 1 },
    { name: 'Down', r: 1, c: 0 },
    { name: 'Left', r: 0, c: -1 }
  ];
  
  dirs.forEach(dir => {
    const nr = row + dir.r;
    const nc = col + dir.c;
    
    if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
      const isWall = dijkstraGrid[nr][nc].isWall;
      const cellD = getCellDOM('dijkstra', nr, nc);
      const isVisited = cellD.classList.contains('node-visited-dijkstra') || cellD.classList.contains('node-path-dijkstra');
      
      let accessClass = 'public';
      let accessLabel = 'public';
      let detail = `Weight: ${dijkstraGrid[nr][nc].weight}`;
      
      if (isWall) {
        accessClass = 'private';
        accessLabel = 'private';
        detail = 'Blocked';
      } else if (isVisited) {
        accessClass = 'protected';
        accessLabel = 'protected';
        detail = `Weight: ${dijkstraGrid[nr][nc].weight} (Visited)`;
      }
      
      const item = document.createElement('div');
      item.className = 'adjacency-item';
      
      let colorVar = '--color-astar'; // green
      if (accessClass === 'private') colorVar = '--color-end'; // rose
      if (accessClass === 'protected') colorVar = '--color-primary'; // indigo
      
      item.style.borderLeft = `3px solid var(${colorVar})`;
      item.innerHTML = `
        <span style="font-weight:500;">${dir.name}: (${nr}, ${nc})</span>
        <span class="access-desc">
          <span style="color: var(${colorVar}); font-family: var(--font-mono); font-weight: 600;">${accessLabel}</span> (${detail})
        </span>
      `;
      listContainer.appendChild(item);
    }
  });
}

/**
 * Updates Live Sidebar counters for private/public/protected node classifications
 */
function updateAccessCounts() {
  let privateCount = 0;
  let dProtected = 0;
  let aProtected = 0;
  
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (dijkstraGrid[r][c].isWall) {
        privateCount++;
      }
      
      // Dijkstra counts
      const cellD = getCellDOM('dijkstra', r, c);
      const isDVisited = cellD.classList.contains('node-visited-dijkstra');
      const isDPath = cellD.classList.contains('node-path-dijkstra');
      if (isDVisited || isDPath) {
        dProtected++;
      }
      
      // A* counts
      const cellA = getCellDOM('astar', r, c);
      const isAVisited = cellA.classList.contains('node-visited-astar');
      const isAPath = cellA.classList.contains('node-path-astar');
      if (isAVisited || isAPath) {
        aProtected++;
      }
    }
  }
  
  const totalNodes = ROWS * COLS;
  const dPublic = totalNodes - privateCount - dProtected;
  const aPublic = totalNodes - privateCount - aProtected;
  
  document.getElementById('count-private').textContent = privateCount;
  document.getElementById('count-public').textContent = `D: ${dPublic} | A*: ${aPublic}`;
  document.getElementById('count-protected').textContent = `D: ${dProtected} | A*: ${aProtected}`;
}

/**
 * Synchronize drawing action to both grids
 */
function syncGridCellEdit(r, c, isWall) {
  if ((r === startNodePos.row && c === startNodePos.col) || (r === endNodePos.row && c === endNodePos.col)) {
    return;
  }
  
  // Update state
  dijkstraGrid[r][c].isWall = isWall;
  astarGrid[r][c].isWall = isWall;
  
  const cellD = getCellDOM('dijkstra', r, c);
  const cellA = getCellDOM('astar', r, c);
  
  if (isWall) {
    cellD.classList.add('node-wall');
    cellA.classList.add('node-wall');
    
    // Clear weights when it becomes a wall
    cellD.classList.remove('node-weighted');
    cellA.classList.remove('node-weighted');
    cellD.removeAttribute('data-weight');
    cellA.removeAttribute('data-weight');
  } else {
    cellD.classList.remove('node-wall');
    cellA.classList.remove('node-wall');
    
    // Restore weights if in random mode
    if (currentWeightMode === 'random') {
      applyRandomWeightsToCell(r, c);
    }
  }
  
  updateAccessCounts();
}

/**
 * Applies random weights to a cell
 */
function applyRandomWeightsToCell(r, c) {
  if ((r === startNodePos.row && c === startNodePos.col) || (r === endNodePos.row && c === endNodePos.col)) {
    return;
  }
  
  if (dijkstraGrid[r][c].isWall) return;
  
  const weight = Math.floor(Math.random() * 8) + 2; // 2 to 9
  dijkstraGrid[r][c].weight = weight;
  astarGrid[r][c].weight = weight;
  
  const cellD = getCellDOM('dijkstra', r, c);
  const cellA = getCellDOM('astar', r, c);
  
  cellD.classList.add('node-weighted');
  cellA.classList.add('node-weighted');
  
  cellD.setAttribute('data-weight', weight);
  cellA.setAttribute('data-weight', weight);
}

/**
 * Regenerates random weights across grid
 */
function randomizeWeights() {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!dijkstraGrid[r][c].isStart && !dijkstraGrid[r][c].isEnd && !dijkstraGrid[r][c].isWall) {
        applyRandomWeightsToCell(r, c);
      }
    }
  }
}

/**
 * Clears weights from grid
 */
function clearWeights() {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      dijkstraGrid[r][c].weight = 1;
      astarGrid[r][c].weight = 1;
      
      const cellD = getCellDOM('dijkstra', r, c);
      const cellA = getCellDOM('astar', r, c);
      
      cellD.classList.remove('node-weighted');
      cellA.classList.remove('node-weighted');
      
      cellD.removeAttribute('data-weight');
      cellA.removeAttribute('data-weight');
    }
  }
}

/**
 * Set up click/drag and hover listeners on grids
 */
function setupEventListeners() {
  const handleCellMouseDown = (e) => {
    if (isVisualizing) return;
    
    const target = e.target;
    if (!target.classList.contains('node')) return;
    
    isMouseDown = true;
    const r = parseInt(target.dataset.row);
    const c = parseInt(target.dataset.col);
    
    lastInteractionNode = { row: r, col: c };
    
    if (r === startNodePos.row && c === startNodePos.col) {
      draggingStart = true;
    } else if (r === endNodePos.row && c === endNodePos.col) {
      draggingEnd = true;
    } else {
      const cellState = dijkstraGrid[r][c];
      isDrawingWalls = !cellState.isWall;
      syncGridCellEdit(r, c, isDrawingWalls);
    }
  };
  
  const handleCellMouseEnter = (e) => {
    const target = e.target;
    if (!target.classList.contains('node')) return;
    
    const r = parseInt(target.dataset.row);
    const c = parseInt(target.dataset.col);
    
    hoveredNode = { row: r, col: c };
    
    // Neighbors Hover Inspector highlights (independent of visualization status)
    highlightHoveredNeighbors(r, c);
    
    if (isVisualizing || !isMouseDown) return;
    
    // Prevent overlapping start & end
    if (draggingStart) {
      if ((r !== endNodePos.row || c !== endNodePos.col) && !dijkstraGrid[r][c].isWall) {
        startNodePos = { row: r, col: c };
        updateStartEndNodes();
      }
    } else if (draggingEnd) {
      if ((r !== startNodePos.row || c !== startNodePos.col) && !dijkstraGrid[r][c].isWall) {
        endNodePos = { row: r, col: c };
        updateStartEndNodes();
      }
    } else {
      // Avoid drawing walls over start/end nodes
      if ((r !== startNodePos.row || c !== startNodePos.col) && (r !== endNodePos.row || c !== endNodePos.col)) {
        syncGridCellEdit(r, c, isDrawingWalls);
      }
    }
  };
  
  const handleCellMouseLeave = () => {
    clearHoverHighlights();
  };
  
  const handleGlobalMouseUp = () => {
    isMouseDown = false;
    draggingStart = false;
    draggingEnd = false;
    lastInteractionNode = null;
  };
  
  // Attach listeners to both grids
  [gridDijkstraContainer, gridAstarContainer].forEach(container => {
    container.addEventListener('mousedown', handleCellMouseDown);
    container.addEventListener('mouseover', handleCellMouseEnter);
    container.addEventListener('mouseout', handleCellMouseLeave);
  });
  
  window.addEventListener('mouseup', handleGlobalMouseUp);
  
  // Speed Slider change
  speedSlider.addEventListener('input', () => {
    const val = parseInt(speedSlider.value);
    if (val < 33) {
      speedLabel.textContent = 'Slow';
    } else if (val < 67) {
      speedLabel.textContent = 'Medium';
    } else {
      speedLabel.textContent = 'Fast';
    }
  });
  
  // Weight Selection Toggles
  weightToggle.querySelectorAll('.toggle-option').forEach(option => {
    option.addEventListener('click', () => {
      if (isVisualizing) return;
      
      weightToggle.querySelector('.active').classList.remove('active');
      option.classList.add('active');
      
      const newMode = option.dataset.value;
      if (newMode !== currentWeightMode) {
        currentWeightMode = newMode;
        if (currentWeightMode === 'random') {
          randomizeWeights();
        } else {
          clearWeights();
        }
      }
    });
  });

  // View Selection Toggles
  viewToggle.querySelectorAll('.toggle-option').forEach(option => {
    option.addEventListener('click', () => {
      viewToggle.querySelector('.active').classList.remove('active');
      option.classList.add('active');
      
      const newView = option.dataset.value;
      visualizationArea.classList.remove('view-dijkstra', 'view-astar');
      
      if (newView === 'dijkstra') {
        visualizationArea.classList.add('view-dijkstra');
      } else if (newView === 'astar') {
        visualizationArea.classList.add('view-astar');
      }
    });
  });
  
  // Buttons
  btnVisualize.addEventListener('click', startVisualizer);
  btnReset.addEventListener('click', resetVisualization);
  
  btnClearWalls.addEventListener('click', () => {
    if (isVisualizing) return;
    
    // Clear walls state
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        dijkstraGrid[r][c].isWall = false;
        astarGrid[r][c].isWall = false;
        
        const cellD = getCellDOM('dijkstra', r, c);
        const cellA = getCellDOM('astar', r, c);
        cellD.classList.remove('node-wall');
        cellA.classList.remove('node-wall');
      }
    }
    
    // If random weight mode is active, randomize weights again for empty grid
    if (currentWeightMode === 'random') {
      randomizeWeights();
    } else {
      clearWeights();
    }
    
    resetVisualization();
  });

  // Save Layout to Backend and Generate Share Link
  btnSaveLayout.addEventListener('click', () => {
    if (isVisualizing) return;

    const payload = {
      startNodePos,
      endNodePos,
      walls: getWallsList(),
      weights: getWeightsMap(),
      weightMode: currentWeightMode
    };

    btnSaveLayout.disabled = true;
    btnSaveLayout.textContent = "Saving...";

    fetch('http://localhost:3000/api/mazes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    .then(res => {
      if (!res.ok) throw new Error('Save failed');
      return res.json();
    })
    .then(data => {
      if (data.success) {
        const shareUrl = window.location.origin + window.location.pathname + '?layout=' + data.id;
        shareLinkInput.value = shareUrl;
        
        // Copy to clipboard
        navigator.clipboard.writeText(shareUrl).then(() => {
          btnSaveLayout.textContent = "Saved & Copied!";
        }).catch(() => {
          btnSaveLayout.textContent = "Saved Layout!";
        });
        
        setTimeout(() => {
          btnSaveLayout.disabled = false;
          btnSaveLayout.textContent = "Save & Share Layout";
        }, 2000);
      }
    })
    .catch(err => {
      console.error(err);
      btnSaveLayout.textContent = "Error Saving";
      setTimeout(() => {
        btnSaveLayout.disabled = false;
        btnSaveLayout.textContent = "Save & Share Layout";
      }, 2000);
    });
  });

  // Export Graph from Backend
  btnExportGraph.addEventListener('click', () => {
    const format = exportFormatSelect.value;
    const payload = {
      walls: getWallsList(),
      weights: getWeightsMap(),
      format
    };

    btnExportGraph.disabled = true;
    btnExportGraph.textContent = "Exporting...";

    fetch('http://localhost:3000/api/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    .then(res => {
      if (!res.ok) throw new Error('Export failed');
      return res.blob();
    })
    .then(blob => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const filenames = { csv: 'adjacency_matrix.csv', json: 'adjacency_list.json', dot: 'graph_structure.dot' };
      a.download = filenames[format] || 'graph.txt';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      
      btnExportGraph.disabled = false;
      btnExportGraph.textContent = "Export Graph File";
    })
    .catch(err => {
      console.error(err);
      btnExportGraph.disabled = false;
      btnExportGraph.textContent = "Export Error";
      setTimeout(() => {
        btnExportGraph.textContent = "Export Graph File";
      }, 2000);
    });
  });

  // Modal Open/Close handlers
  btnOpenReport.addEventListener('click', () => {
    reportModal.classList.add('active');
  });

  btnCloseModal.addEventListener('click', () => {
    reportModal.classList.remove('active');
  });

  reportModal.addEventListener('click', (e) => {
    if (e.target === reportModal) {
      reportModal.classList.remove('active');
    }
  });
}

/**
 * Returns an array of walls currently placed on the grid
 */
function getWallsList() {
  const list = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (dijkstraGrid[r][c].isWall) {
        list.push({ row: r, col: c });
      }
    }
  }
  return list;
}

/**
 * Returns a map of node coordinates to their random weight value
 */
function getWeightsMap() {
  const map = {};
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (dijkstraGrid[r][c].weight > 1) {
        map[`${r},${c}`] = dijkstraGrid[r][c].weight;
      }
    }
  }
  return map;
}


/**
 * Calculates animation interval based on speed slider value (non-linear)
 */
function getDelayFromSpeed() {
  const val = parseInt(speedSlider.value);
  if (val === 100) return 2; // Maximum speed
  // Scaled from 500ms at slider=1 to 5ms at slider=99
  return Math.floor(500 * Math.pow((101 - val) / 100, 1.5));
}

/**
 * Resets search state without modifying walls or weights
 */
function resetVisualization() {
  // Cancel any running timers
  clearTimeout(animationTimeoutId);
  isVisualizing = false;
  
  // Enable UI controls
  enableControls();
  
  // Clear classes from cells
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cellD = getCellDOM('dijkstra', r, c);
      const cellA = getCellDOM('astar', r, c);
      
      cellD.classList.remove('node-visited-dijkstra', 'node-path-dijkstra');
      cellA.classList.remove('node-visited-astar', 'node-path-astar');
      
      // Reset state tracking variables
      dijkstraGrid[r][c].visited = false;
      dijkstraGrid[r][c].distance = Infinity;
      dijkstraGrid[r][c].parent = null;
      
      astarGrid[r][c].visited = false;
      astarGrid[r][c].g = Infinity;
      astarGrid[r][c].f = Infinity;
      astarGrid[r][c].parent = null;
    }
  }
  
  // Reset Stats Display
  document.getElementById('stat-dijkstra-visited').textContent = '0';
  document.getElementById('stat-astar-visited').textContent = '0';
  document.getElementById('stat-dijkstra-path').textContent = '0';
  document.getElementById('stat-astar-path').textContent = '0';
  document.getElementById('stat-dijkstra-time').textContent = '0 ms';
  document.getElementById('stat-astar-time').textContent = '0 ms';
  
  // Reset PQ panels
  document.getElementById('pq-dijkstra').innerHTML = '<div class="pq-empty">Queue is empty</div>';
  document.getElementById('pq-astar').innerHTML = '<div class="pq-empty">Queue is empty</div>';
  
  updateAccessCounts();
  btnOpenReport.disabled = true;
}

/**
 * Helper to deep-copy grid state objects
 */
function cloneGridState(grid) {
  return grid.map(row => row.map(node => ({
    row: node.row,
    col: node.col,
    isStart: node.isStart,
    isEnd: node.isEnd,
    isWall: node.isWall,
    weight: node.weight
  })));
}

/**
 * Runs algorithms instantaneously to measure raw CPU time
 */
function measureRealComplexityTimes() {
  const dClone = cloneGridState(dijkstraGrid);
  const aClone = cloneGridState(astarGrid);
  
  const startD = dClone[startNodePos.row][startNodePos.col];
  const endD = dClone[endNodePos.row][endNodePos.col];
  
  const startA = aClone[startNodePos.row][startNodePos.col];
  const endA = aClone[endNodePos.row][endNodePos.col];
  
  // Measure Dijkstra time
  const tD0 = performance.now();
  const dGen = dijkstraGenerator(dClone, startD, endD);
  let resD = dGen.next();
  while (!resD.done) {
    resD = dGen.next();
  }
  const tD1 = performance.now();
  const dTime = tD1 - tD0;
  
  // Measure A* time
  const tA0 = performance.now();
  const aGen = astarGenerator(aClone, startA, endA);
  let resA = aGen.next();
  while (!resA.done) {
    resA = aGen.next();
  }
  const tA1 = performance.now();
  const aTime = tA1 - tA0;
  
  return { dijkstra: dTime, astar: aTime };
}

/**
 * Starts the synchronized step-by-step pathfinding visualizer
 */
function startVisualizer() {
  if (isVisualizing) return;
  
  // Reset previous visual states first
  resetVisualization();
  
  isVisualizing = true;
  disableControls();
  
  // Measure real computational time instantly first
  const realTimes = measureRealComplexityTimes();
  
  const startNodeD = dijkstraGrid[startNodePos.row][startNodePos.col];
  const endNodeD = dijkstraGrid[endNodePos.row][endNodePos.col];
  const startNodeA = astarGrid[startNodePos.row][startNodePos.col];
  const endNodeA = astarGrid[endNodePos.row][endNodePos.col];
  
  // Initialize generators for visual traversal
  dijkstraGen = dijkstraGenerator(dijkstraGrid, startNodeD, endNodeD);
  astarGen = astarGenerator(astarGrid, startNodeA, endNodeA);
  
  let dijkstraFinished = false;
  let astarFinished = false;
  let dPath = [];
  let aPath = [];
  
  function step() {
    if (!isVisualizing) return;
    
    // Dijkstra search step
    if (!dijkstraFinished) {
      const nextD = dijkstraGen.next();
      if (nextD.done) {
        dijkstraFinished = true;
      } else {
        const val = nextD.value;
        document.getElementById('stat-dijkstra-visited').textContent = val.visitedCount;
        if (val.queue) {
          updatePQPanel('pq-dijkstra', val.queue);
        }
        
        if (val.type === 'visit' && val.node) {
          const cell = getCellDOM('dijkstra', val.node.row, val.node.col);
          if (!val.node.isStart && !val.node.isEnd) {
            cell.classList.add('node-visited-dijkstra');
          }
        }
        
        if (val.type === 'success') {
          dijkstraFinished = true;
          dPath = val.path;
          document.getElementById('stat-dijkstra-time').textContent = `${realTimes.dijkstra.toFixed(3)} ms`;
        } else if (val.type === 'failure') {
          dijkstraFinished = true;
          dPath = [];
          document.getElementById('stat-dijkstra-time').textContent = `${realTimes.dijkstra.toFixed(3)} ms`;
        }
      }
    }
    
    // A* search step
    if (!astarFinished) {
      const nextA = astarGen.next();
      if (nextA.done) {
        astarFinished = true;
      } else {
        const val = nextA.value;
        document.getElementById('stat-astar-visited').textContent = val.visitedCount;
        if (val.queue) {
          updatePQPanel('pq-astar', val.queue);
        }
        
        if (val.type === 'visit' && val.node) {
          const cell = getCellDOM('astar', val.node.row, val.node.col);
          if (!val.node.isStart && !val.node.isEnd) {
            cell.classList.add('node-visited-astar');
          }
        }
        
        if (val.type === 'success') {
          astarFinished = true;
          aPath = val.path;
          document.getElementById('stat-astar-time').textContent = `${realTimes.astar.toFixed(3)} ms`;
        } else if (val.type === 'failure') {
          astarFinished = true;
          aPath = [];
          document.getElementById('stat-astar-time').textContent = `${realTimes.astar.toFixed(3)} ms`;
        }
      }
    }
    
    updateAccessCounts();
    
    if (dijkstraFinished && astarFinished) {
      // Both algorithms finished. Draw shortest paths!
      animatePaths(dPath, aPath);
    } else {
      const delay = getDelayFromSpeed();
      animationTimeoutId = setTimeout(step, delay);
    }
  }
  
  // Trigger first step
  step();
}

/**
 * Sequentially highlights the final shortest path for both grids
 */
function animatePaths(dPath, aPath) {
  let dIdx = 0;
  let aIdx = 0;
  
  function drawPathStep() {
    if (!isVisualizing) return;
    
    let active = false;
    
    if (dIdx < dPath.length) {
      const node = dPath[dIdx];
      if (!node.isStart && !node.isEnd) {
        const cell = getCellDOM('dijkstra', node.row, node.col);
        cell.classList.add('node-path-dijkstra');
      }
      dIdx++;
      active = true;
    }
    
    if (aIdx < aPath.length) {
      const node = aPath[aIdx];
      if (!node.isStart && !node.isEnd) {
        const cell = getCellDOM('astar', node.row, node.col);
        cell.classList.add('node-path-astar');
      }
      aIdx++;
      active = true;
    }
    
    if (active) {
      setTimeout(drawPathStep, 25);
    } else {
      // Fully complete!
      isVisualizing = false;
      enableControls();
      
      const dCost = dPath.reduce((sum, n) => sum + (n.isStart ? 0 : n.weight), 0);
      const aCost = aPath.reduce((sum, n) => sum + (n.isStart ? 0 : n.weight), 0);
      
      document.getElementById('stat-dijkstra-path').textContent = dPath.length > 0 ? dCost : 'No Path';
      document.getElementById('stat-astar-path').textContent = aPath.length > 0 ? aCost : 'No Path';
      
      updateAccessCounts();
      fetchComplexityReport();
    }
  }
  
  drawPathStep();
}

/**
 * Fetches server-side graph traversal complexity metrics and populates the academic modal report
 */
function fetchComplexityReport() {
  const payload = {
    startNodePos,
    endNodePos,
    walls: getWallsList(),
    weights: getWeightsMap()
  };

  fetch('http://localhost:3000/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  .then(res => {
    if (!res.ok) throw new Error('Analysis failed');
    return res.json();
  })
  .then(data => {
    if (data.success) {
      const m = data.metrics;
      
      // Populate Dijkstra column
      document.getElementById('report-d-visited').textContent = m.dijkstra.visited;
      document.getElementById('report-d-relaxations').textContent = m.dijkstra.relaxations;
      document.getElementById('report-d-heap').textContent = m.dijkstra.peakQueue;
      document.getElementById('report-d-cost').textContent = m.dijkstra.pathCost;

      // Populate A* column
      document.getElementById('report-a-visited').textContent = m.astar.visited;
      document.getElementById('report-a-relaxations').textContent = m.astar.relaxations;
      document.getElementById('report-a-heap').textContent = m.astar.peakQueue;
      document.getElementById('report-a-cost').textContent = m.astar.pathCost;
      document.getElementById('report-a-heuristic').textContent = `${m.astar.avgHeuristicDeviation} deviation`;

      // Enable Developer Suite report button
      btnOpenReport.disabled = false;
      
      // Automatically trigger the comparison modal popup
      reportModal.classList.add('active');
    }
  })
  .catch(err => {
    console.error('Error fetching complexity report:', err);
  });
}


/**
 * Updates Priority Queue panel listing in the DOM
 */
function updatePQPanel(pqElementId, queueItems) {
  const container = document.getElementById(pqElementId);
  container.innerHTML = '';
  
  if (queueItems.length === 0) {
    container.innerHTML = '<div class="pq-empty">Queue is empty</div>';
    return;
  }
  
  const displayLimit = 8;
  const itemsToShow = queueItems.slice(0, displayLimit);
  
  itemsToShow.forEach(item => {
    const div = document.createElement('div');
    div.className = 'pq-item';
    
    const costText = Number.isInteger(item.cost) ? item.cost : item.cost.toFixed(1);
    
    div.innerHTML = `
      <span class="pq-item-node">(${item.row}, ${item.col})</span>
      <span class="pq-item-cost">f: ${costText}</span>
    `;
    container.appendChild(div);
  });
  
  if (queueItems.length > displayLimit) {
    const remaining = queueItems.length - displayLimit;
    const div = document.createElement('div');
    div.className = 'pq-empty';
    div.style.marginTop = '0.25rem';
    div.textContent = `+ ${remaining} more in queue`;
    container.appendChild(div);
  }
}

/**
 * Disables interactive elements during animation
 */
function disableControls() {
  btnVisualize.disabled = true;
  btnVisualize.style.opacity = 0.5;
  btnVisualize.style.cursor = 'not-allowed';
  
  btnClearWalls.disabled = true;
  btnClearWalls.style.opacity = 0.5;
  btnClearWalls.style.cursor = 'not-allowed';
  
  weightToggle.style.pointerEvents = 'none';
  weightToggle.style.opacity = 0.5;
}

/**
 * Restores control interactions
 */
function enableControls() {
  btnVisualize.disabled = false;
  btnVisualize.style.opacity = 1;
  btnVisualize.style.cursor = 'pointer';
  
  btnClearWalls.disabled = false;
  btnClearWalls.style.opacity = 1;
  btnClearWalls.style.cursor = 'pointer';
  
  weightToggle.style.pointerEvents = 'auto';
  weightToggle.style.opacity = 1;
}

/**
 * Theme Management Logic
 */
const themeToggleBtn = document.getElementById('theme-toggle');
const themeIcon = document.getElementById('theme-icon');

let currentTheme = localStorage.getItem('theme') || 'light';
document.documentElement.setAttribute('data-theme', currentTheme);

function updateThemeIcon() {
  if (currentTheme === 'light') {
    // Show Moon icon (for switching to dark mode)
    themeIcon.innerHTML = `<path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"></path>`;
    themeToggleBtn.title = "Switch to Dark Mode";
  } else {
    // Show Sun icon (for switching to light mode)
    themeIcon.innerHTML = `
      <circle cx="12" cy="12" r="5"></circle>
      <line x1="12" y1="1" x2="12" y2="3"></line>
      <line x1="12" y1="21" x2="12" y2="23"></line>
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
      <line x1="1" y1="12" x2="3" y2="12"></line>
      <line x1="21" y1="12" x2="23" y2="12"></line>
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
    `;
    themeToggleBtn.title = "Switch to Light Mode";
  }
}

themeToggleBtn.addEventListener('click', () => {
  currentTheme = currentTheme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', currentTheme);
  localStorage.setItem('theme', currentTheme);
  updateThemeIcon();
});

// Kick off initialization
window.onload = () => {
  init();
  updateThemeIcon();
};
