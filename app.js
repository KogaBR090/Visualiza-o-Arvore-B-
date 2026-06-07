class BPlusNode {
  constructor(leaf = false) {
    this.leaf = leaf;
    this.keys = [];
    this.children = [];
    this.parent = null;
    this.next = null;
  }
}

class BPlusTree {
  constructor(order = 4) {
    this.setOrder(order);
    this.root = new BPlusNode(true);
  }

  setOrder(order) {
    this.order = Math.max(3, Number(order) || 4);
    this.maxKeys = this.order - 1;
    this.minLeafKeys = Math.ceil(this.maxKeys / 2);
    this.minInternalChildren = Math.ceil(this.order / 2);
  }

  searchPath(value) {
    const path = [];
    let node = this.root;

    while (node) {
      path.push(node);
      if (node.leaf) {
        return { found: node.keys.includes(value), path };
      }

      let index = 0;
      while (index < node.keys.length && value >= node.keys[index]) {
        index += 1;
      }
      node = node.children[index];
    }

    return { found: false, path };
  }

  insert(value) {
    const result = this.searchPath(value);
    const leaf = result.path[result.path.length - 1];

    if (leaf.keys.includes(value)) {
      return { inserted: false, message: `O valor ${value} já existe na B+ tree.` };
    }

    this._insertIntoLeaf(leaf, value);
    this._fixOverflow(leaf);
    return { inserted: true, message: `Valor ${value} inserido na B+ tree.` };
  }

  remove(value) {
    const searchResult = this.searchPath(value);
    const leaf = searchResult.path[searchResult.path.length - 1];
    const position = leaf.keys.indexOf(value);

    if (position === -1) {
      return { removed: false, message: `O valor ${value} não foi encontrado na B+ tree.` };
    }

    leaf.keys.splice(position, 1);
    this._rebalanceAfterDelete(leaf);
    return { removed: true, message: `Valor ${value} removido da B+ tree.` };
  }

  _insertIntoLeaf(leaf, value) {
    let index = 0;
    while (index < leaf.keys.length && leaf.keys[index] < value) {
      index += 1;
    }
    leaf.keys.splice(index, 0, value);
  }

  _fixOverflow(node) {
    if (node.keys.length <= this.maxKeys) {
      return;
    }

    if (node.leaf) {
      this._splitLeaf(node);
      return;
    }

    this._splitInternal(node);
  }

  _splitLeaf(leaf) {
    const splitIndex = Math.ceil(leaf.keys.length / 2);
    const right = new BPlusNode(true);
    right.keys = leaf.keys.splice(splitIndex);
    right.next = leaf.next;
    leaf.next = right;
    right.parent = leaf.parent;

    const promotedKey = right.keys[0];
    this._insertIntoParent(leaf, promotedKey, right);
  }

  _splitInternal(node) {
    const splitIndex = Math.floor(node.keys.length / 2);
    const promotedKey = node.keys[splitIndex];

    const right = new BPlusNode(false);
    right.keys = node.keys.slice(splitIndex + 1);
    right.children = node.children.slice(splitIndex + 1);

    right.children.forEach((child) => {
      child.parent = right;
    });

    node.keys = node.keys.slice(0, splitIndex);
    node.children = node.children.slice(0, splitIndex + 1);

    right.parent = node.parent;
    this._insertIntoParent(node, promotedKey, right);
  }

  _insertIntoParent(leftNode, key, rightNode) {
    if (!leftNode.parent) {
      const newRoot = new BPlusNode(false);
      newRoot.keys = [key];
      newRoot.children = [leftNode, rightNode];
      leftNode.parent = newRoot;
      rightNode.parent = newRoot;
      this.root = newRoot;
      return;
    }

    const parent = leftNode.parent;
    const leftIndex = parent.children.indexOf(leftNode);
    parent.keys.splice(leftIndex, 0, key);
    parent.children.splice(leftIndex + 1, 0, rightNode);
    rightNode.parent = parent;
    this._fixOverflow(parent);
  }

  _rebalanceAfterDelete(node) {
    if (node === this.root) {
      this._normalizeRoot();
      return;
    }

    if (node.leaf) {
      if (node.keys.length >= this.minLeafKeys) {
        this._refreshParentKeys(node.parent);
        return;
      }
      this._rebalanceLeaf(node);
      return;
    }

    if (node.children.length >= this.minInternalChildren) {
      this._refreshParentKeys(node.parent);
      return;
    }

    this._rebalanceInternal(node);
  }

  _rebalanceLeaf(node) {
    const parent = node.parent;
    const index = parent.children.indexOf(node);
    const leftSibling = index > 0 ? parent.children[index - 1] : null;
    const rightSibling = index < parent.children.length - 1 ? parent.children[index + 1] : null;

    if (leftSibling && leftSibling.keys.length > this.minLeafKeys) {
      node.keys.unshift(leftSibling.keys.pop());
      parent.keys[index - 1] = node.keys[0];
      return;
    }

    if (rightSibling && rightSibling.keys.length > this.minLeafKeys) {
      node.keys.push(rightSibling.keys.shift());
      parent.keys[index] = rightSibling.keys[0];
      return;
    }

    if (leftSibling) {
      leftSibling.keys.push(...node.keys);
      leftSibling.next = node.next;
      parent.keys.splice(index - 1, 1);
      parent.children.splice(index, 1);
      this._rebalanceAfterDelete(parent);
      return;
    }

    if (rightSibling) {
      node.keys.push(...rightSibling.keys);
      node.next = rightSibling.next;
      parent.keys.splice(index, 1);
      parent.children.splice(index + 1, 1);
      this._rebalanceAfterDelete(parent);
    }
  }

  _rebalanceInternal(node) {
    const parent = node.parent;
    const index = parent.children.indexOf(node);
    const leftSibling = index > 0 ? parent.children[index - 1] : null;
    const rightSibling = index < parent.children.length - 1 ? parent.children[index + 1] : null;

    if (leftSibling && leftSibling.children.length > this.minInternalChildren) {
      const borrowedKey = parent.keys[index - 1];
      const borrowedChild = leftSibling.children.pop();
      const replacementKey = leftSibling.keys.pop();

      node.keys.unshift(borrowedKey);
      node.children.unshift(borrowedChild);
      borrowedChild.parent = node;
      parent.keys[index - 1] = replacementKey;
      return;
    }

    if (rightSibling && rightSibling.children.length > this.minInternalChildren) {
      const borrowedKey = parent.keys[index];
      const borrowedChild = rightSibling.children.shift();
      const replacementKey = rightSibling.keys.shift();

      node.keys.push(borrowedKey);
      node.children.push(borrowedChild);
      borrowedChild.parent = node;
      parent.keys[index] = replacementKey;
      return;
    }

    if (leftSibling) {
      leftSibling.keys.push(parent.keys[index - 1]);
      leftSibling.keys.push(...node.keys);
      leftSibling.children.push(...node.children);
      node.children.forEach((child) => {
        child.parent = leftSibling;
      });
      parent.keys.splice(index - 1, 1);
      parent.children.splice(index, 1);
      this._rebalanceAfterDelete(parent);
      return;
    }

    if (rightSibling) {
      node.keys.push(parent.keys[index]);
      node.keys.push(...rightSibling.keys);
      node.children.push(...rightSibling.children);
      rightSibling.children.forEach((child) => {
        child.parent = node;
      });
      parent.keys.splice(index, 1);
      parent.children.splice(index + 1, 1);
      this._rebalanceAfterDelete(parent);
    }
  }

  _refreshParentKeys(node) {
    if (!node || node.leaf) {
      return;
    }

    for (let index = 0; index < node.keys.length; index += 1) {
      node.keys[index] = this._getSeparator(node.children[index + 1]);
    }
  }

  _getSeparator(node) {
    let current = node;
    while (current && !current.leaf) {
      current = current.children[0];
    }
    return current ? current.keys[0] : null;
  }

  _normalizeRoot() {
    if (!this.root.leaf && this.root.children.length === 1) {
      this.root = this.root.children[0];
      this.root.parent = null;
      return;
    }

    if (!this.root.leaf && this.root.children.length === 0) {
      this.root = new BPlusNode(true);
    }
  }

  values() {
    const values = [];
    let node = this.root;

    while (node && !node.leaf) {
      node = node.children[0];
    }

    while (node) {
      values.push(...node.keys);
      node = node.next;
    }

    return values;
  }

  nodeCount() {
    let count = 0;
    this.traverse((node) => {
      count += 1;
    });
    return count;
  }

  height() {
    let level = 0;
    let node = this.root;
    while (node) {
      level += 1;
      node = node.leaf ? null : node.children[0];
    }
    return level;
  }

  traverse(callback) {
    const visit = (node, depth = 0) => {
      callback(node, depth);
      if (!node.leaf) {
        node.children.forEach((child) => visit(child, depth + 1));
      }
    };

    visit(this.root);
  }
}

class BSTNode {
  constructor(value) {
    this.value = value;
    this.left = null;
    this.right = null;
  }
}

class BinarySearchTree {
  constructor() {
    this.root = null;
  }

  insert(value) {
    const path = [];
    if (!this.root) {
      this.root = new BSTNode(value);
      return { inserted: true, path: [this.root] };
    }

    let current = this.root;
    while (current) {
      path.push(current);
      if (value === current.value) {
        return { inserted: false, path };
      }
      if (value < current.value) {
        if (!current.left) {
          current.left = new BSTNode(value);
          path.push(current.left);
          return { inserted: true, path };
        }
        current = current.left;
      } else {
        if (!current.right) {
          current.right = new BSTNode(value);
          path.push(current.right);
          return { inserted: true, path };
        }
        current = current.right;
      }
    }

    return { inserted: false, path };
  }

  search(value) {
    const path = [];
    let current = this.root;
    while (current) {
      path.push(current);
      if (value === current.value) {
        return { found: true, path };
      }
      current = value < current.value ? current.left : current.right;
    }
    return { found: false, path };
  }

  remove(value) {
    const removeNode = (node, target) => {
      if (!node) {
        return { node: null, removed: false };
      }

      if (target < node.value) {
        const result = removeNode(node.left, target);
        node.left = result.node;
        return { node, removed: result.removed };
      }

      if (target > node.value) {
        const result = removeNode(node.right, target);
        node.right = result.node;
        return { node, removed: result.removed };
      }

      if (!node.left) {
        return { node: node.right, removed: true };
      }
      if (!node.right) {
        return { node: node.left, removed: true };
      }

      let successorParent = node;
      let successor = node.right;
      while (successor.left) {
        successorParent = successor;
        successor = successor.left;
      }
      node.value = successor.value;
      if (successorParent === node) {
        successorParent.right = successor.right;
      } else {
        successorParent.left = successor.right;
      }
      return { node, removed: true };
    };

    const result = removeNode(this.root, value);
    this.root = result.node;
    return result;
  }

  nodeCount() {
    let count = 0;
    this.traverse(() => {
      count += 1;
    });
    return count;
  }

  height() {
    const measure = (node) => (node ? 1 + Math.max(measure(node.left), measure(node.right)) : 0);
    return measure(this.root);
  }

  traverse(callback) {
    const visit = (node, depth = 0) => {
      if (!node) {
        return;
      }
      callback(node, depth);
      visit(node.left, depth + 1);
      visit(node.right, depth + 1);
    };

    visit(this.root);
  }
}

class BTreeNode {
  constructor(leaf = false) {
    this.leaf = leaf;
    this.keys = [];
    this.children = [];
    this.parent = null;
  }
}

class BTree {
  constructor(order = 4) {
    this.setOrder(order);
    this.root = new BTreeNode(true);
  }

  setOrder(order) {
    this.order = Math.max(3, Number(order) || 4);
    this.maxKeys = this.order - 1;
    this.minKeys = Math.ceil(this.order / 2) - 1;
  }

  search(value) {
    const path = [];
    const _search = (node) => {
      if (!node) return { found: false, path };
      path.push(node);
      let i = 0;
      while (i < node.keys.length && value > node.keys[i]) i++;
      if (i < node.keys.length && value === node.keys[i]) return { found: true, path };
      if (node.leaf) return { found: false, path };
      return _search(node.children[i]);
    };
    return _search(this.root);
  }

  insert(value) {
    const { found } = this.search(value);
    if (found) return { inserted: false, message: `O valor ${value} já existe na B-Tree.` };

    let node = this.root;
    if (node.keys.length === this.maxKeys) {
      const newRoot = new BTreeNode(false);
      newRoot.children.push(this.root);
      this.root.parent = newRoot;
      this._split(newRoot, 0);
      this.root = newRoot;
    }
    this._insertNonFull(this.root, value);
    return { inserted: true, message: `Valor ${value} inserido na B-Tree.` };
  }

  _insertNonFull(node, value) {
    let i = node.keys.length - 1;
    if (node.leaf) {
      while (i >= 0 && value < node.keys[i]) {
        node.keys[i + 1] = node.keys[i];
        i--;
      }
      node.keys[i + 1] = value;
    } else {
      while (i >= 0 && value < node.keys[i]) i--;
      i++;
      if (node.children[i].keys.length === this.maxKeys) {
        this._split(node, i);
        if (value > node.keys[i]) i++;
      }
      this._insertNonFull(node.children[i], value);
    }
  }

  _split(parent, index) {
    const node = parent.children[index];
    const newNode = new BTreeNode(node.leaf);
    const mid = Math.floor(this.maxKeys / 2);
    const promotedKey = node.keys[mid];

    newNode.keys = node.keys.splice(mid + 1);
    if (!node.leaf) {
      newNode.children = node.children.splice(mid + 1);
      newNode.children.forEach(child => child.parent = newNode);
    }

    node.keys.splice(mid, 1); // remove promoted key from original node

    parent.keys.splice(index, 0, promotedKey);
    parent.children.splice(index + 1, 0, newNode);
    newNode.parent = parent;
  }

  remove(value) {
    const _remove = (node, val) => {
      let i = 0;
      while (i < node.keys.length && val > node.keys[i]) i++;

      if (i < node.keys.length && val === node.keys[i]) {
        if (node.leaf) {
          node.keys.splice(i, 1);
        } else {
          const leftChild = node.children[i];
          const rightChild = node.children[i + 1];
          if (leftChild.keys.length > this.minKeys) {
            const pred = this._getPredecessor(leftChild);
            node.keys[i] = pred;
            _remove(leftChild, pred);
          } else if (rightChild.keys.length > this.minKeys) {
            const succ = this._getSuccessor(rightChild);
            node.keys[i] = succ;
            _remove(rightChild, succ);
          } else {
            this._merge(node, i);
            _remove(leftChild, val);
          }
        }
      } else {
        if (node.leaf) return false;
        let child = node.children[i];
        if (child.keys.length === this.minKeys) {
          this._fill(node, i);
          child = node.children[i]; // might have changed after fill
        }
        _remove(child, val);
      }
      return true;
    };

    const { found } = this.search(value);
    if (!found) return { removed: false, message: `O valor ${value} não foi encontrado na B-Tree.` };

    _remove(this.root, value);
    if (this.root.keys.length === 0 && !this.root.leaf) {
      this.root = this.root.children[0];
      this.root.parent = null;
    }
    return { removed: true, message: `Valor ${value} removido da B-Tree.` };
  }

  _getPredecessor(node) {
    while (!node.leaf) node = node.children[node.children.length - 1];
    return node.keys[node.keys.length - 1];
  }

  _getSuccessor(node) {
    while (!node.leaf) node = node.children[0];
    return node.keys[0];
  }

  _fill(parent, index) {
    if (index > 0 && parent.children[index - 1].keys.length > this.minKeys) {
      this._borrowFromPrev(parent, index);
    } else if (index < parent.children.length - 1 && parent.children[index + 1].keys.length > this.minKeys) {
      this._borrowFromNext(parent, index);
    } else {
      if (index < parent.children.length - 1) this._merge(parent, index);
      else this._merge(parent, index - 1);
    }
  }

  _borrowFromPrev(parent, index) {
    const child = parent.children[index];
    const sibling = parent.children[index - 1];
    child.keys.unshift(parent.keys[index - 1]);
    if (!child.leaf) {
      const childOfSibling = sibling.children.pop();
      child.children.unshift(childOfSibling);
      childOfSibling.parent = child;
    }
    parent.keys[index - 1] = sibling.keys.pop();
  }

  _borrowFromNext(parent, index) {
    const child = parent.children[index];
    const sibling = parent.children[index + 1];
    child.keys.push(parent.keys[index]);
    if (!child.leaf) {
      const childOfSibling = sibling.children.shift();
      child.children.push(childOfSibling);
      childOfSibling.parent = child;
    }
    parent.keys[index] = sibling.keys.shift();
  }

  _merge(parent, index) {
    const left = parent.children[index];
    const right = parent.children[index + 1];
    left.keys.push(parent.keys[index]);
    left.keys.push(...right.keys);
    if (!left.leaf) {
      left.children.push(...right.children);
      right.children.forEach(child => child.parent = left);
    }
    parent.keys.splice(index, 1);
    parent.children.splice(index + 1, 1);
  }

  traverse(callback) {
    const visit = (node, depth = 0) => {
      callback(node, depth);
      if (!node.leaf) {
        node.children.forEach((child) => visit(child, depth + 1));
      }
    };
    visit(this.root);
  }
}

const state = {
  treeType: "bplus",
  bplusTree: new BPlusTree(4),
  bst: new BinarySearchTree(),
  btree: new BTree(4),
  compareType: 'bst',
  scale: 1,
  animation: {
    steps: [],
    index: 0,
    running: false,
    interval: 600,
  },
};

const dom = {
  operationSelect: document.getElementById("operationSelect"),
  valueInput: document.getElementById("valueInput"),
  orderInput: document.getElementById("orderInput"),
  seedInput: document.getElementById("seedInput"),
  executeButton: document.getElementById("executeButton"),
  randomButton: document.getElementById("randomButton"),
  clearButton: document.getElementById("clearButton"),
  loadSeedButton: document.getElementById("loadSeedButton"),
  messageBar: document.getElementById("messageBar"),
  compareTypeSelect: document.getElementById('compareTypeSelect'),
  leftTreeCanvas: document.getElementById('leftTreeCanvas'),
  rightTreeCanvas: document.getElementById('rightTreeCanvas'),
  scaleInput: document.getElementById('scaleInput'),
  scaleLabel: document.getElementById('scaleLabel'),
  rightTreeKicker: document.getElementById('rightTreeKicker'),
  rightTreeTitle: document.getElementById('rightTreeTitle'),
};

const TREE_CONFIG = {
  bplus: {
    label: "B+ Tree",
    title: "B+ Tree",
    kicker: "Estrutura balanceada por blocos",
    tree: () => state.bplusTree,
    orderEnabled: true,
    emptyMessage: "Insira dados para visualizar a B+ Tree.",
  },
  bst: {
    label: "Árvore Binária de Busca",
    title: "Árvore Binária de Busca",
    kicker: "Estrutura binária clássica",
    tree: () => state.bst,
    orderEnabled: false,
    emptyMessage: "Insira dados para visualizar a árvore binária.",
  },
  btree: {
    label: "Árvore B",
    title: "Árvore B",
    kicker: "Estrutura balanceada multi-vias",
    tree: () => state.btree,
    orderEnabled: true,
    emptyMessage: "Insira dados para visualizar a árvore B.",
  },
};

function parseNumbers(text) {
  return text
    .split(/[,;\s]+/)
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isFinite(item));
}

function setMessage(text) {
  dom.messageBar.textContent = text;
}

function syncMetrics() {
  // Only ensure B+ order input is enabled/disabled appropriately.
  dom.orderInput.disabled = false;
}

function makeSvg(width = 1600, height = 620) {
  return `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Visualização da árvore">
      <defs>
        <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="rgba(0, 0, 0, 0.14)" />
        </filter>
      </defs>
    </svg>
  `;
}

function renderBPlusTree(tree, canvasElement, highlightNodes = new Set()) {
  const scale = state.scale;
  const width = 1600;
  const levelMap = new Map();

  tree.traverse((node, depth) => {
    if (!levelMap.has(depth)) {
      levelMap.set(depth, []);
    }
    levelMap.get(depth).push(node);
  });

  const levels = [...levelMap.keys()];
  const yGap = (levels.length > 1 ? 110 : 140) * scale;
  const topOffset = 80 * scale;
  const height = Math.max(620, topOffset + levels.length * yGap + 100 * scale);
  
  const rootWidth = 64 * scale;
  const values = tree.values();
  const maxValueLength = values.length ? Math.max(...values.map((value) => String(value).length)) : 1;
  const leafNodeWidth = (68 + maxValueLength * 14) * scale;

  const positions = new Map();
  levels.forEach((depth) => {
    const nodes = levelMap.get(depth);
    const spacing = width / (nodes.length + 1);
    nodes.forEach((node, index) => {
      const x = spacing * (index + 1);
      const y = topOffset + depth * yGap;
      positions.set(node, { x, y });
    });
  });

  let svg = makeSvg(width, height).replace('</svg>', '');

  tree.traverse((node) => {
    if (node.parent) {
      const from = positions.get(node.parent);
      const to = positions.get(node);
      svg += `<line class="link-line" x1="${from.x}" y1="${from.y + 20 * scale}" x2="${to.x}" y2="${to.y - 28 * scale}" />`;
    }
  });

  tree.traverse((node, depth) => {
    const position = positions.get(node);
    const baseWidth = node.leaf ? Math.max(leafNodeWidth * 1.25, node.keys.length * 72 * scale + 36 * scale) : Math.max(rootWidth * 1.2, node.keys.length * 82 * scale + 36 * scale);
    const x = position.x - baseWidth / 2;
    const y = position.y - 36 * scale;
    const heightRect = (node.leaf ? 72 : 64) * scale;
    const keys = node.keys.length ? node.keys.join(' | ') : '∅';

    const isHighlight = highlightNodes.has(node);
    svg += `
      <g filter="url(#shadow)">
        <rect class="node-rect${isHighlight ? ' path' : ''}" x="${x}" y="${y}" rx="${14 * scale}" ry="${14 * scale}" width="${baseWidth}" height="${heightRect}" />
        <text class="node-text" style="font-size: ${16 * scale}px" x="${position.x}" y="${position.y + 2 * scale}" text-anchor="middle">${keys}</text>
      </g>
    `;

    if (node.leaf && node.next && positions.has(node.next)) {
      const next = positions.get(node.next);
      svg += `<line class="leaf-chain" x1="${position.x + baseWidth / 2}" y1="${position.y + 20 * scale}" x2="${next.x - baseWidth / 2}" y2="${next.y + 20 * scale}" />`;
    }
  });

  svg += '</svg>';
  canvasElement.innerHTML = svg;
}

function renderBST(tree, canvasElement, highlightNodes = new Set()) {
  const scale = state.scale;
  const width = 1600;
  const nodes = [];
  tree.traverse((node, depth) => {
    nodes.push({ node, depth });
  });

  if (nodes.length === 0) {
    const height = 620;
    const emptyMessage = TREE_CONFIG[state.treeType].emptyMessage;
    const canvas = canvasElement || dom.rightTreeCanvas || dom.leftTreeCanvas;
    canvas.innerHTML = `${makeSvg(width, height).replace('</svg>', '')}<text x="50%" y="50%" text-anchor="middle" class="node-text">${emptyMessage}</text></svg>`;
    return;
  }

  const positions = new Map();
  const widths = new Map();

  const leafCount = nodes.filter(({ node }) => !node.left && !node.right).length || 1;
  const horizontalSpacing = width / (leafCount + 1);
  let leafIndex = 0;

  const assign = (node, depth = 0) => {
    if (!node) {
      return { width: 0 };
    }

    const left = assign(node.left, depth + 1);
    const right = assign(node.right, depth + 1);
    const nodeWidth = 96 * scale; // wider nodes for BST for better visibility
    const subtreeWidth = Math.max(nodeWidth, left.width + right.width + horizontalSpacing * 0.6);
    widths.set(node, nodeWidth);

    let x;
    if (!node.left && !node.right) {
      x = (leafIndex + 1) * horizontalSpacing;
      leafIndex += 1;
    } else if (node.left && node.right) {
      const leftPos = positions.get(node.left).x;
      const rightPos = positions.get(node.right).x;
      x = (leftPos + rightPos) / 2;
    } else if (node.left) {
      x = positions.get(node.left).x + horizontalSpacing * 0.45;
    } else {
      x = positions.get(node.right).x - horizontalSpacing * 0.45;
    }

    positions.set(node, { x, y: (110 + depth * 122) * scale });
    return { width: subtreeWidth };
  };

  assign(tree.root, 0);

  const maxDepth = Math.max(...nodes.map(n => n.depth));
  const height = Math.max(620, (110 + maxDepth * 122 + 100) * scale);

  let svg = makeSvg(width, height).replace('</svg>', '');

  tree.traverse((node) => {
    if (node.left) {
      const from = positions.get(node);
      const to = positions.get(node.left);
      svg += `<line class="link-line" x1="${from.x}" y1="${from.y + 18 * scale}" x2="${to.x}" y2="${to.y - 22 * scale}" />`;
    }
    if (node.right) {
      const from = positions.get(node);
      const to = positions.get(node.right);
      svg += `<line class="link-line" x1="${from.x}" y1="${from.y + 18 * scale}" x2="${to.x}" y2="${to.y - 22 * scale}" />`;
    }
  });

  tree.traverse((node) => {
    const position = positions.get(node);
    const isHighlight = highlightNodes.has(node);
    svg += `
      <g filter="url(#shadow)">
        <circle class="node-rect${isHighlight ? ' path' : ''}" cx="${position.x}" cy="${position.y}" r="${36 * scale}" />
        <text class="node-text" style="font-size: ${16 * scale}px" x="${position.x}" y="${position.y + 6 * scale}" text-anchor="middle">${node.value}</text>
      </g>
    `;
  });

  svg += '</svg>';
  canvasElement.innerHTML = svg;
}

function renderBTree(tree, canvasElement, highlightNodes = new Set()) {
  const scale = state.scale;
  const width = 1600;
  const levelMap = new Map();

  tree.traverse((node, depth) => {
    if (!levelMap.has(depth)) {
      levelMap.set(depth, []);
    }
    levelMap.get(depth).push(node);
  });

  const levels = [...levelMap.keys()];
  const yGap = (levels.length > 1 ? 110 : 140) * scale;
  const topOffset = 80 * scale;
  const height = Math.max(620, topOffset + levels.length * yGap + 100 * scale);
  
  const rootWidth = 64 * scale;
  const values = [];
  tree.traverse(node => values.push(...node.keys));
  const maxValueLength = values.length ? Math.max(...values.map((value) => String(value).length)) : 1;
  const nodeWidthBase = (68 + maxValueLength * 14) * scale;

  const positions = new Map();
  levels.forEach((depth) => {
    const nodes = levelMap.get(depth);
    const spacing = width / (nodes.length + 1);
    nodes.forEach((node, index) => {
      const x = spacing * (index + 1);
      const y = topOffset + depth * yGap;
      positions.set(node, { x, y });
    });
  });

  let svg = makeSvg(width, height).replace('</svg>', '');

  tree.traverse((node) => {
    if (node.parent) {
      const from = positions.get(node.parent);
      const to = positions.get(node);
      svg += `<line class="link-line" x1="${from.x}" y1="${from.y + 20 * scale}" x2="${to.x}" y2="${to.y - 28 * scale}" />`;
    }
  });

  tree.traverse((node, depth) => {
    const position = positions.get(node);
    const baseWidth = Math.max(nodeWidthBase, node.keys.length * 72 * scale + 36 * scale);
    const x = position.x - baseWidth / 2;
    const y = position.y - 36 * scale;
    const heightRect = 64 * scale;
    const keys = node.keys.length ? node.keys.join(' | ') : '∅';

    const isHighlight = highlightNodes.has(node);
    svg += `
      <g filter="url(#shadow)">
        <rect class="node-rect${isHighlight ? ' path' : ''}" x="${x}" y="${y}" rx="${14 * scale}" ry="${14 * scale}" width="${baseWidth}" height="${heightRect}" />
        <text class="node-text" style="font-size: ${16 * scale}px" x="${position.x}" y="${position.y + 2 * scale}" text-anchor="middle">${keys}</text>
      </g>
    `;
  });

  svg += '</svg>';
  canvasElement.innerHTML = svg;
}

function renderAll() {
  syncMetrics();
  const config = TREE_CONFIG[state.treeType];
  const tree = config.tree();
  // left: B+ Tree always
  renderBPlusTree(state.bplusTree, dom.leftTreeCanvas);
  // right: selected compare tree
  const rightConfig = TREE_CONFIG[state.compareType];
  const rightTree = rightConfig.tree();
  if (state.compareType === 'bst') {
    renderBST(rightTree, dom.rightTreeCanvas);
  } else if (state.compareType === 'btree') {
    renderBTree(rightTree, dom.rightTreeCanvas);
  } else {
    renderBPlusTree(rightTree, dom.rightTreeCanvas);
  }
}

function applyOperation(operation, rawValue) {
  const value = Number(rawValue);

  if (!Number.isFinite(value)) {
    setMessage('Digite um número válido antes de executar a operação.');
    return;
  }

  if (operation === 'insert') {
    const steps = [];
    if (state.compareType === 'bst') {
      const bstPath = state.bst.search(value).path || [];
      bstPath.forEach((n) => steps.push({ side: 'right', node: n, action: 'visit' }));
      steps.push({ side: 'right', value, action: 'insert' });
    } else if (state.compareType === 'btree') {
      const btreeRes = state.btree.search(value);
      btreeRes.path.forEach((n) => steps.push({ side: 'right', node: n, action: 'visit' }));
      steps.push({ side: 'right', value, action: 'insert' });
    }
    const bplusPath = state.bplusTree.searchPath(value).path || [];
    bplusPath.forEach((n) => steps.push({ side: 'left', node: n, action: 'visit' }));
    steps.push({ side: 'left', value, action: 'insert' });

    animateSteps(steps, () => {
      const result = state.bplusTree.insert(value);
      state.bst.insert(value);
      state.btree.insert(value);
      setMessage(result.message || `Valor ${value} inserido.`);
      renderAll();
    });
    return;
  }

  if (operation === 'remove') {
    const steps = [];
    if (state.compareType === 'bst') {
      const bstPath = state.bst.search(value).path || [];
      bstPath.forEach((n) => steps.push({ side: 'right', node: n, action: 'visit' }));
      steps.push({ side: 'right', value, action: 'remove' });
    } else if (state.compareType === 'btree') {
      const btreeRes = state.btree.search(value);
      btreeRes.path.forEach((n) => steps.push({ side: 'right', node: n, action: 'visit' }));
      steps.push({ side: 'right', value, action: 'remove' });
    }
    const bplusPath = state.bplusTree.searchPath(value).path || [];
    bplusPath.forEach((n) => steps.push({ side: 'left', node: n, action: 'visit' }));
    steps.push({ side: 'left', value, action: 'remove' });

    animateSteps(steps, () => {
      const result = state.bplusTree.remove(value);
      state.bst.remove(value);
      state.btree.remove(value);
      setMessage(result.message || `Valor ${value} removido.`);
      renderAll();
    });
    return;
  }

  const steps = [];
  if (state.compareType === 'bst') {
    const bstRes = state.bst.search(value);
    bstRes.path.forEach((n) => steps.push({ side: 'right', node: n, action: 'visit' }));
    steps.push({ side: 'right', action: 'done', found: bstRes.found });
  } else if (state.compareType === 'btree') {
    const btreeRes = state.btree.search(value);
    btreeRes.path.forEach((n) => steps.push({ side: 'right', node: n, action: 'visit' }));
    steps.push({ side: 'right', action: 'done', found: btreeRes.found });
  }
  const bplusRes = state.bplusTree.searchPath(value);
  bplusRes.path.forEach((n) => steps.push({ side: 'left', node: n, action: 'visit' }));
  steps.push({ side: 'left', action: 'done', found: bplusRes.found });

  animateSteps(steps, () => {
    const found = bplusRes.found || (state.compareType === 'bst' && state.bst.search(value).found) || (state.compareType === 'btree' && state.btree.search(value).found);
    setMessage(`Pesquisa por ${value}: ${found ? 'valor encontrado' : 'valor não encontrado'}.`);
    renderAll();
  });
}

function loadSeedValues() {
  const values = parseNumbers(dom.seedInput.value);
  if (!values.length) {
    setMessage('Digite uma sequência válida de números para carregar os dados iniciais.');
    return;
  }

  const order = Number(dom.orderInput.value) || 4;
  state.bplusTree = new BPlusTree(order);
  state.bst = new BinarySearchTree();
  state.btree = new BTree(order);

  values.forEach((value) => {
    state.bplusTree.insert(value);
    state.bst.insert(value);
    state.btree.insert(value);
  });

  setMessage(`Dados iniciais carregados: ${values.join(', ')}.`);
  renderAll();
}

function randomExample() {
  const values = Array.from({ length: 10 }, () => Math.floor(Math.random() * 90) + 10);
  dom.seedInput.value = values.join(', ');
  // Do not auto-load seed data on startup. Start with empty structures
  // so the user can create the first nodes via 'Inserir'.
  setMessage('Pronto. Use Inserir para começar a popular a árvore.');
}

function animateSteps(steps, onEnd) {
  if (!steps || !steps.length) {
    onEnd && onEnd();
    return;
  }
  state.animation.steps = steps;
  state.animation.index = 0;
  state.animation.running = true;

  const highlightSets = { left: new Set(), right: new Set() };

  const tick = () => {
    const step = state.animation.steps[state.animation.index];
    if (!step) {
      clearInterval(timer);
      state.animation.running = false;
      onEnd && onEnd();
      return;
    }

    // clear previous highlights
    highlightSets.left.clear();
    highlightSets.right.clear();

    if (step.action === 'visit' && step.node) {
      if (step.side === 'left') highlightSets.left.add(step.node);
      else highlightSets.right.add(step.node);
    }

    // render with highlights
    renderBPlusTree(state.bplusTree, dom.leftTreeCanvas, highlightSets.left);
    const rightConfig = TREE_CONFIG[state.compareType];
    const rightTree = rightConfig.tree();
    if (state.compareType === 'bst') {
      renderBST(rightTree, dom.rightTreeCanvas, highlightSets.right);
    } else if (state.compareType === 'btree') {
      renderBTree(rightTree, dom.rightTreeCanvas, highlightSets.right);
    } else {
      renderBPlusTree(rightTree, dom.rightTreeCanvas, highlightSets.right);
    }

    state.animation.index += 1;
  };

  const timer = setInterval(tick, state.animation.interval);
  tick();
}

function clearAll() {
  const order = Number(dom.orderInput.value) || 4;
  state.bplusTree = new BPlusTree(order);
  state.bst = new BinarySearchTree();
  state.btree = new BTree(order);
  setMessage('Estruturas limpas.');
  renderAll();
}

function updateCompareType() {
  state.compareType = dom.compareTypeSelect.value || 'bst';
  const config = TREE_CONFIG[state.compareType];
  dom.rightTreeKicker.textContent = config.kicker;
  dom.rightTreeTitle.textContent = config.title;
  renderAll();
}

dom.compareTypeSelect.addEventListener('change', () => {
  updateCompareType();
});

dom.executeButton.addEventListener('click', () => {
  applyOperation(dom.operationSelect.value, dom.valueInput.value);
});

dom.randomButton.addEventListener('click', () => {
  randomExample();
});

dom.clearButton.addEventListener('click', () => {
  clearAll();
});

dom.loadSeedButton.addEventListener('click', () => {
  const nextOrder = Number(dom.orderInput.value) || 4;
  state.bplusTree.setOrder(nextOrder);
  loadSeedValues();
});

dom.valueInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    applyOperation(dom.operationSelect.value, dom.valueInput.value);
  }
});

dom.scaleInput.addEventListener('input', () => {
  state.scale = parseFloat(dom.scaleInput.value) || 1;
  dom.scaleLabel.textContent = `${Math.round(state.scale * 100)}%`;
  renderAll();
});

updateCompareType();

loadSeedValues();
