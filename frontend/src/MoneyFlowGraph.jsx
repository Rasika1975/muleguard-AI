const WIDTH = 1000;
const HEIGHT = 600;

function getNodePositions(nodes, edges) {
  const positions = nodes.map((node, index) => {
    const angle = index * 2.399963;
    const radius = 42 + Math.sqrt(index + 1) * 29;
    const roleOffset = node.role === "sender" ? -95 : 95;

    return {
      id: node.id,
      x: WIDTH / 2 + Math.cos(angle) * radius + roleOffset,
      y: HEIGHT / 2 - 20 + Math.sin(angle) * radius * 0.72,
    };
  });
  const indices = new Map(positions.map((position, index) => [position.id, index]));
  const links = edges
    .map((edge) => ({
      source: indices.get(edge.source),
      target: indices.get(edge.target),
    }))
    .filter((edge) => edge.source !== undefined && edge.target !== undefined);
  const forces = positions.map(() => ({ x: 0, y: 0 }));

  for (let iteration = 0; iteration < 80; iteration += 1) {
    forces.forEach((force) => {
      force.x = 0;
      force.y = 0;
    });

    for (let first = 0; first < positions.length; first += 1) {
      for (let second = first + 1; second < positions.length; second += 1) {
        const dx = positions[first].x - positions[second].x;
        const dy = positions[first].y - positions[second].y;
        const distanceSquared = Math.max(dx * dx + dy * dy, 64);
        const force = 5200 / distanceSquared;
        forces[first].x += dx * force;
        forces[first].y += dy * force;
        forces[second].x -= dx * force;
        forces[second].y -= dy * force;
      }
    }

    links.forEach(({ source, target }) => {
      const dx = positions[target].x - positions[source].x;
      const dy = positions[target].y - positions[source].y;
      const distance = Math.max(Math.hypot(dx, dy), 1);
      const force = (distance - 175) * 0.008;
      const fx = (dx / distance) * force;
      const fy = (dy / distance) * force;

      forces[source].x += fx;
      forces[source].y += fy;
      forces[target].x -= fx;
      forces[target].y -= fy;
    });

    positions.forEach((position, index) => {
      const preferredX = nodes[index].role === "sender" ? 320 : 680;
      forces[index].x += (preferredX - position.x) * 0.012;
      forces[index].y += (HEIGHT / 2 - position.y) * 0.006;
      position.x = Math.min(930, Math.max(70, position.x + forces[index].x * 0.08));
      position.y = Math.min(510, Math.max(70, position.y + forces[index].y * 0.08));
    });
  }

  return new Map(positions.map(({ id, x, y }) => [id, { x, y }]));
}

function formatAmount(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;
}

export default function MoneyFlowGraph({
  nodes = [],
  edges = [],
  frozenIds = [],
  onNodeClick,
}) {
  if (nodes.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-emerald-950 bg-[#07120f] text-sm text-slate-400">
        No flagged transactions to display.
      </div>
    );
  }

  const positions = getNodePositions(nodes, edges);

  return (
    <div className="overflow-x-auto rounded-xl border border-emerald-950 bg-[#06100d]">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block h-auto min-w-[700px] w-full"
        role="group"
        aria-label="Interactive money flow transaction graph"
      >
        <defs>
          <pattern id="money-flow-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="#163027" />
          </pattern>
          <radialGradient id="money-flow-background">
            <stop offset="0%" stopColor="#0b1c16" />
            <stop offset="100%" stopColor="#06100d" />
          </radialGradient>
          <filter id="money-flow-glow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <marker
            id="money-flow-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
          </marker>
        </defs>

        <rect width={WIDTH} height={HEIGHT} fill="url(#money-flow-background)" />
        <rect width={WIDTH} height={HEIGHT} fill="url(#money-flow-grid)" opacity="0.58" />

        {edges.map((edge, index) => {
          const source = positions.get(edge.source);
          const target = positions.get(edge.target);
          if (!source || !target) return null;

          const dx = target.x - source.x;
          const dy = target.y - source.y;
          const distance = Math.max(Math.hypot(dx, dy), 1);
          const unitX = dx / distance;
          const unitY = dy / distance;
          const bend = (index % 2 === 0 ? 1 : -1) * (18 + (index % 4) * 5);
          const controlX = (source.x + target.x) / 2 - (dy / distance) * bend;
          const controlY = (source.y + target.y) / 2 + (dx / distance) * bend;
          const startX = source.x + unitX * 22;
          const startY = source.y + unitY * 22;
          const endX = target.x - unitX * 24;
          const endY = target.y - unitY * 24;
          const edgeColor =
            frozenIds.includes(edge.source) || frozenIds.includes(edge.target)
              ? "#f5b82e"
              : Number(edge.risk) >= 50
                ? "#ff6558"
                : "#35c99a";
          const labelX = (source.x + 2 * controlX + target.x) / 4;
          const labelY = (source.y + 2 * controlY + target.y) / 4 - 8;

          return (
            <g key={`${edge.source}-${edge.target}-${index}`}>
              <path
                d={`M ${startX} ${startY} Q ${controlX} ${controlY} ${endX} ${endY}`}
                fill="none"
                stroke={edgeColor}
                strokeWidth="2"
                strokeDasharray="5 5"
                strokeOpacity="0.9"
                markerEnd="url(#money-flow-arrow)"
              >
                <title>
                  {edge.source} to {edge.target} · {formatAmount(edge.amount)} · Risk{" "}
                  {Number(edge.risk) || 0}%
                </title>
              </path>
              <text
                x={labelX}
                y={labelY}
                fill={edgeColor}
                fontSize="11"
                fontWeight="600"
                textAnchor="middle"
                paintOrder="stroke"
                stroke="#06100d"
                strokeWidth="4"
                strokeLinejoin="round"
              >
                {formatAmount(edge.amount)}
              </text>
            </g>
          );
        })}

        {nodes.map((node) => {
          const position = positions.get(node.id);
          const isFrozen = frozenIds.includes(node.id);
          const isFlagged = node.role !== "sender";
          const risk = Number(node.risk) || 0;
          const color = isFrozen ? "#f5b82e" : isFlagged ? "#ff6558" : "#35d6a0";
          const label = String(node.id);
          const status = isFrozen ? "FROZEN" : isFlagged ? `${Math.round(risk)}% RISK` : "NORMAL";

          return (
            <g
              key={node.id}
              transform={`translate(${position.x} ${position.y})`}
              role="button"
              tabIndex={0}
              aria-label={`${label}, ${status.toLowerCase()}`}
              className="cursor-pointer outline-none"
              onClick={() => onNodeClick?.(node)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onNodeClick?.(node);
                }
              }}
            >
              <circle r="28" fill={color} opacity="0.08" filter="url(#money-flow-glow)" />
              <circle r="20" fill="#0a1712" stroke={color} strokeWidth="2" />
              <circle r="12" fill={color} opacity="0.12" stroke={color} strokeWidth="1" />
              <circle r="4.5" fill={color} />
              <text
                y="39"
                textAnchor="middle"
                fill="#d3e2dc"
                fontSize="10"
                fontWeight="600"
              >
                {label.length > 18 ? `${label.slice(0, 15)}…` : label}
              </text>
              <text
                y="53"
                textAnchor="middle"
                fill={color}
                fontSize="9"
                fontWeight="700"
              >
                {status}
              </text>
              <title>
                {label} · {isFlagged ? "Flagged mule" : "Normal account"} · Risk {risk}%
                {isFrozen ? " · Frozen" : ""}
              </title>
            </g>
          );
        })}

        <g transform={`translate(24 ${HEIGHT - 24})`} fontSize="10" fill="#92a89e">
          <circle cx="4" cy="0" r="4" fill="#35d6a0" />
          <text x="14" y="4">Normal</text>
          <circle cx="84" cy="0" r="4" fill="#ff6558" />
          <text x="94" y="4">Flagged mule</text>
          <circle cx="194" cy="0" r="4" fill="#f5b82e" />
          <text x="204" y="4">Frozen</text>
          <text x={WIDTH - 280} y="4" fill="#71877d">
            ─ ─ → Transfer direction
          </text>
        </g>
      </svg>
    </div>
  );
}
