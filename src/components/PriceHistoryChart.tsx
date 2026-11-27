import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PricePoint } from '../types/deals';
import {
  formatMxn,
  formatMxnCompact,
  formatShortChartDate,
  formatSpanishDate,
} from '../services/dataService';

interface PriceHistoryChartProps {
  history: PricePoint[];
  basePrice: number;
  currentPrice: number;
  lowestPrice: number;
  gamePassPrice?: number | null;
  lowestGamePassPrice?: number | null;
  heightClass?: string;
}

interface ChartDatum {
  timestamp: number;
  isoDate: string;
  label: string;
  basePrice: number;
  salePrice: number;
  gamePassPrice: number | null;
}

interface TooltipPayloadEntry {
  payload: ChartDatum;
}

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}) {
  if (!active || !payload || payload.length === 0) return null;

  const point = payload[0].payload;
  const publicDiscount =
    point.basePrice > 0 && point.salePrice < point.basePrice
      ? Math.round(((point.basePrice - point.salePrice) / point.basePrice) * 100)
      : 0;

  return (
    <div className="rounded-lg border border-[#262B36] bg-[#0F1115]/95 px-3.5 py-2.5 text-xs shadow-lg">
      <p className="font-medium text-[#D1D5DB]">
        {formatSpanishDate(point.isoDate)}
      </p>
      <div className="mt-2 space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#9CA3AF]">Precio público:</span>
          <span className="font-bold text-[#22C55E]">
            {formatMxn(point.salePrice)}
          </span>
        </div>
        {point.gamePassPrice !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#9CA3AF]">Con Game Pass:</span>
            <span className="font-bold text-[#22D3EE]">
              {formatMxn(point.gamePassPrice)}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#9CA3AF]">Precio base:</span>
          <span className="text-[#D1D5DB]">{formatMxn(point.basePrice)}</span>
        </div>
        {publicDiscount > 0 && (
          <div className="flex items-center justify-between gap-4 border-t border-[#262B36] pt-1">
            <span className="text-[#9CA3AF]">Descuento público:</span>
            <span className="font-semibold text-[#86EFAC]">
              -{publicDiscount}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function PriceHistoryChart({
  history,
  basePrice,
  currentPrice,
  lowestPrice,
  gamePassPrice = null,
  lowestGamePassPrice = null,
  heightClass = 'h-64',
}: PriceHistoryChartProps) {
  const sorted = [...history].sort(
    (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
  );

  const nowIso = new Date().toISOString();
  const chartData: ChartDatum[] = sorted.map((item) => ({
    timestamp: new Date(item.recordedAt).getTime(),
    isoDate: item.recordedAt,
    label: formatShortChartDate(item.recordedAt),
    basePrice: item.basePrice,
    salePrice: item.salePrice,
    gamePassPrice:
      item.gamePassPrice !== undefined ? item.gamePassPrice : null,
  }));

  const lastPoint = chartData[chartData.length - 1];
  const todayTs = new Date(nowIso).getTime();
  if (!lastPoint) {
    const yesterday = new Date(todayTs - 86_400_000).toISOString();
    chartData.push(
      {
        timestamp: todayTs - 86_400_000,
        isoDate: yesterday,
        label: formatShortChartDate(yesterday),
        basePrice,
        salePrice: currentPrice,
        gamePassPrice,
      },
      {
        timestamp: todayTs,
        isoDate: nowIso,
        label: 'Hoy',
        basePrice,
        salePrice: currentPrice,
        gamePassPrice,
      }
    );
  } else if (todayTs - lastPoint.timestamp > 43_200_000) {
    chartData.push({
      timestamp: todayTs,
      isoDate: nowIso,
      label: 'Hoy',
      basePrice,
      salePrice: currentPrice,
      gamePassPrice,
    });
  } else if (chartData.length === 1) {
    const prevDate = new Date(lastPoint.timestamp - 86_400_000).toISOString();
    chartData.unshift({
      timestamp: lastPoint.timestamp - 86_400_000,
      isoDate: prevDate,
      label: formatShortChartDate(prevDate),
      basePrice: lastPoint.basePrice,
      salePrice: lastPoint.salePrice,
      gamePassPrice: lastPoint.gamePassPrice,
    });
  }

  const hasGamePassSeries = chartData.some((d) => d.gamePassPrice !== null);

  const maxPrice = Math.max(
    basePrice,
    ...chartData.map((d) =>
      Math.max(d.basePrice, d.salePrice, d.gamePassPrice ?? 0)
    )
  );
  const yMax = Math.max(50, Math.ceil((maxPrice * 1.12) / 50) * 50);

  return (
    <div className="w-full">
      <div className={`${heightClass} w-full`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 14, right: 16, left: 4, bottom: 8 }}
          >
            <CartesianGrid
              stroke="#262B36"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              stroke="#6B7280"
              tick={{ fill: '#9CA3AF', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: '#262B36' }}
              minTickGap={24}
            />
            <YAxis
              domain={[0, yMax]}
              stroke="#6B7280"
              tick={{ fill: '#9CA3AF', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={64}
              tickFormatter={(value: number) => `$${Math.round(value)}`}
            />
            <Tooltip
              content={<CustomTooltip />}
              cursor={{ stroke: '#4B5563', strokeWidth: 1 }}
            />

            {/* Línea de referencia del mínimo histórico público */}
            {lowestPrice > 0 && (
              <ReferenceLine
                y={lowestPrice}
                stroke="#F59E0B"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: `Mín. público ${formatMxnCompact(lowestPrice)}`,
                  position: 'insideTopRight',
                  fill: '#FCD34D',
                  fontSize: 11,
                }}
              />
            )}

            {/* Línea de referencia del mínimo histórico con Game Pass */}
            {lowestGamePassPrice !== null &&
              lowestGamePassPrice > 0 &&
              lowestGamePassPrice < lowestPrice - 0.01 && (
                <ReferenceLine
                  y={lowestGamePassPrice}
                  stroke="#06B6D4"
                  strokeDasharray="3 3"
                  strokeWidth={1.5}
                  label={{
                    value: `Mín. Game Pass ${formatMxnCompact(lowestGamePassPrice)}`,
                    position: 'insideBottomRight',
                    fill: '#22D3EE',
                    fontSize: 11,
                  }}
                />
              )}

            {/* Precio base (línea punteada gris) */}
            <Line
              type="stepAfter"
              dataKey="basePrice"
              name="Precio base"
              stroke="#6B7280"
              strokeWidth={1.5}
              strokeDasharray="5 5"
              dot={false}
              activeDot={{ r: 3, fill: '#9CA3AF', stroke: '#0F1115' }}
              isAnimationActive={false}
            />

            {/* Precio público (línea sólida verde Xbox) */}
            <Line
              type="stepAfter"
              dataKey="salePrice"
              name="Precio público"
              stroke="#22C55E"
              strokeWidth={2.5}
              dot={false}
              activeDot={{
                r: 5,
                fill: '#22C55E',
                stroke: '#0F1115',
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />

            {/* Precio con Game Pass (línea sólida cian cuando existan ofertas GP) */}
            {hasGamePassSeries && (
              <Line
                type="stepAfter"
                dataKey="gamePassPrice"
                name="Con Game Pass"
                stroke="#22D3EE"
                strokeWidth={2}
                connectNulls={false}
                dot={{ r: 3, fill: '#22D3EE', stroke: '#0F1115' }}
                activeDot={{
                  r: 5,
                  fill: '#22D3EE',
                  stroke: '#0F1115',
                  strokeWidth: 2,
                }}
                isAnimationActive={false}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Leyenda limpia en español */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#9CA3AF]">
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block h-0.5 w-4 bg-[#22C55E]"
            aria-hidden="true"
          />
          <span>Precio público</span>
        </span>
        {hasGamePassSeries && (
          <span className="inline-flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-4 bg-[#22D3EE]"
              aria-hidden="true"
            />
            <span>Con Game Pass</span>
          </span>
        )}
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#6B7280]"
            aria-hidden="true"
          />
          <span>Precio base</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#F59E0B]"
            aria-hidden="true"
          />
          <span>Mínimo público</span>
        </span>
      </div>
    </div>
  );
}
