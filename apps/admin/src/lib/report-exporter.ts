import { analyticsApi, ordersApi, productsApi, staffApi } from './api';
import { DashboardMetrics, Order, OrderStatus, Product, User } from './types';

export interface ExecutiveReportInput {
  startDate: string;
  endDate: string;
  periodLabel: string;
  generatedBy?: string;
  cachedMetrics?: DashboardMetrics | null;
}

interface CompiledExecutiveData {
  periodLabel: string;
  startDate: string;
  endDate: string;
  generatedAt: Date;
  generatedBy: string;
  metrics: DashboardMetrics;
  periodOrders: Order[];
  inRouteOrders: Order[];
  transitCash: number;
  products: Product[];
  staff: User[];
  productsMap: Record<string, Product>;
}

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_KITCHEN: 'En espera de cazo',
  IN_PREPARATION: 'En preparación',
  READY_FOR_PICKUP: 'Listo para despacho',
  OUT_FOR_DELIVERY: 'En ruta de entrega',
  DELIVERED: 'Entregado',
  CANCELLED: 'Cancelado',
};

const ORDER_TYPE_LABELS: Record<string, string> = {
  DELIVERY: 'Domicilio (Delivery)',
  COUNTER: 'Mostrador',
  DINE_IN: 'Comedor',
};

function formatCurrencyMXN(value: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function formatDateTimeMX(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return String(isoOrDate);
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeHtml(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function compileReportData(input: ExecutiveReportInput): Promise<CompiledExecutiveData> {
  const [freshMetrics, ordersRes, products, staff] = await Promise.all([
    analyticsApi
      .getDashboard(input.startDate, input.endDate)
      .catch(() => input.cachedMetrics || null),
    ordersApi
      .list({ limit: 100 })
      .catch(() => ({ items: [] as Order[], total: 0, page: 1, totalPages: 1 })),
    productsApi.list(true).catch(() => [] as Product[]),
    staffApi.listEmployees().catch(() => [] as User[]),
  ]);

  const productsMap: Record<string, Product> = {};
  products.forEach((p) => {
    productsMap[p.id] = p;
  });

  const allOrders = ordersRes.items || [];
  const startMs = new Date(input.startDate).getTime();
  const endMs = new Date(input.endDate).getTime();

  const periodOrders = allOrders.filter((o) => {
    const t = new Date(o.createdAt).getTime();
    if (Number.isNaN(t)) return true;
    return t >= startMs && t <= endMs;
  });

  const inRouteOrders = allOrders.filter((o) => o.status === 'OUT_FOR_DELIVERY');
  const transitCash = inRouteOrders.reduce((acc, o) => acc + (Number(o.total) || 0), 0);

  // Si el endpoint de analítica no devolvió datos, respaldar con cálculo sobre las órdenes del periodo
  const deliveredInPeriod = periodOrders.filter((o) => o.status === 'DELIVERED');
  const computedSales = deliveredInPeriod.reduce((acc, o) => acc + (Number(o.total) || 0), 0);
  const computedOrders = periodOrders.filter((o) => o.status !== 'CANCELLED').length;

  const metrics: DashboardMetrics = freshMetrics || {
    totalSales: computedSales,
    totalOrders: computedOrders,
    averageTicket: computedOrders > 0 ? computedSales / computedOrders : 0,
    topItems: [],
  };

  return {
    periodLabel: input.periodLabel,
    startDate: input.startDate,
    endDate: input.endDate,
    generatedAt: new Date(),
    generatedBy: input.generatedBy || 'Administrador General',
    metrics,
    periodOrders,
    inRouteOrders,
    transitCash,
    products,
    staff,
    productsMap,
  };
}

/**
 * Descarga inmediata del Reporte Ejecutivo en formato CSV compatible con Microsoft Excel (UTF-8 con BOM).
 */
export async function exportExecutiveReportCsv(input: ExecutiveReportInput): Promise<string> {
  const data = await compileReportData(input);
  const rows: string[][] = [];

  const deliveredCount = data.periodOrders.filter((o) => o.status === 'DELIVERED').length;
  const cancelledCount = data.periodOrders.filter((o) => o.status === 'CANCELLED').length;
  const pendingOrPrepCount = data.periodOrders.filter(
    (o) => o.status === 'PENDING_KITCHEN' || o.status === 'IN_PREPARATION' || o.status === 'READY_FOR_PICKUP'
  ).length;

  const activeProducts = data.products.filter((p) => p.isAvailable && !p.deletedAt);
  const outOfStockProducts = data.products.filter((p) => !p.isAvailable && !p.deletedAt);
  const activeStaff = data.staff.filter((u) => u.isActive !== false && !u.deletedAt);
  const activeDrivers = activeStaff.filter((u) => u.role === 'DELIVERY_DRIVER');
  const activeKitchen = activeStaff.filter((u) => u.role === 'KITCHEN_OPERATOR');

  // 1. Encabezado corporativo
  rows.push(['BAUTISTAGO — REPORTE EJECUTIVO DE OPERACIÓN Y VENTAS']);
  rows.push(['Sucursal', 'Matriz Centro • San Miguel de Allende, Gto.']);
  rows.push(['Periodo Consultado', data.periodLabel]);
  rows.push([
    'Rango de Fechas',
    `${formatDateTimeMX(data.startDate)} al ${formatDateTimeMX(data.endDate)}`,
  ]);
  rows.push(['Fecha de Generación', formatDateTimeMX(data.generatedAt)]);
  rows.push(['Generado por', data.generatedBy]);
  rows.push([]);

  // 2. Resumen de KPIs
  rows.push(['1. INDICADORES CLAVE DE DESEMPEÑO (KPIs)']);
  rows.push(['Indicador', 'Valor', 'Detalle Operativo']);
  rows.push([
    'Ventas Totales',
    formatCurrencyMXN(data.metrics.totalSales),
    'Ingresos acumulados de comandas en el periodo',
  ]);
  rows.push([
    'Comandas Totales (Analítica)',
    String(data.metrics.totalOrders ?? 0),
    `${deliveredCount} entregadas • ${pendingOrPrepCount} activas • ${cancelledCount} canceladas`,
  ]);
  rows.push([
    'Ticket Promedio',
    formatCurrencyMXN(data.metrics.averageTicket),
    'Promedio por orden registrada',
  ]);
  rows.push([
    'Efectivo en Ruta Actual',
    formatCurrencyMXN(data.transitCash),
    `${data.inRouteOrders.length} pedidos actualmente en tránsito`,
  ]);
  rows.push([
    'Estado del Catálogo en Cazo',
    `${activeProducts.length} disponibles / ${outOfStockProducts.length} agotados`,
    `Total de productos activos en menú: ${activeProducts.length + outOfStockProducts.length}`,
  ]);
  rows.push([
    'Personal Operativo Activo',
    `${activeStaff.length} colaboradores`,
    `${activeKitchen.length} en cocina • ${activeDrivers.length} repartidores`,
  ]);
  rows.push([]);

  // 3. Top productos vendidos
  rows.push(['2. CORTES Y PLATILLOS MÁS VENDIDOS EN EL PERIODO']);
  rows.push(['Posición', 'Producto / Corte', 'Categoría', 'Precio Unitario', 'Unidades / Kg Despachados', 'Estado Actual']);
  if (data.metrics.topItems && data.metrics.topItems.length > 0) {
    data.metrics.topItems.forEach((item, idx) => {
      const prod = data.productsMap[item.productId];
      rows.push([
        `#${idx + 1}`,
        item.productName || prod?.name || `Producto ${item.productId.slice(0, 8)}`,
        prod?.category || 'Carnitas',
        prod ? formatCurrencyMXN(prod.price) : 'S/D',
        String(item._sum?.quantity ?? 0),
        prod ? (prod.isAvailable ? 'Disponible en Cazo' : 'Agotado') : 'Activo',
      ]);
    });
  } else {
    rows.push(['-', 'Sin ventas registradas en este rango de fechas', '-', '-', '0', '-']);
  }
  rows.push([]);

  // 4. Desglose de comandas del periodo
  rows.push(['3. DESGLOSE DE COMANDAS DEL PERIODO']);
  rows.push([
    'Folio',
    'Fecha y Hora',
    'Cliente',
    'Modalidad',
    'Estado',
    'Repartidor Asignado',
    'Dirección / Destino',
    'Subtotal (MXN)',
    'Envío (MXN)',
    'Total (MXN)',
  ]);
  if (data.periodOrders.length > 0) {
    data.periodOrders.forEach((order) => {
      rows.push([
        `#${order.orderNumber}`,
        formatDateTimeMX(order.createdAt),
        order.customer?.name || 'Cliente Mostrador',
        ORDER_TYPE_LABELS[order.orderType] || order.orderType,
        ORDER_STATUS_LABELS[order.status] || order.status,
        order.driver?.name || 'Sin asignar',
        order.deliveryAddress || 'Entrega en sucursal',
        formatCurrencyMXN(order.subtotal ?? order.total ?? 0),
        formatCurrencyMXN(order.deliveryFee ?? 0),
        formatCurrencyMXN(order.total ?? 0),
      ]);
    });
  } else {
    rows.push(['-', '-', 'No se encontraron comandas en el rango seleccionado', '-', '-', '-', '-', '$0.00', '$0.00', '$0.00']);
  }
  rows.push([]);

  // 5. Inventario de catálogo
  rows.push(['4. INVENTARIO Y PRECIOS VIGENTES EN CATÁLOGO']);
  rows.push(['Producto', 'Categoría', 'Esquema de Venta', 'Precio Vigente', 'Disponibilidad']);
  data.products
    .filter((p) => !p.deletedAt)
    .forEach((prod) => {
      const pricingLabel =
        prod.pricingType === 'BY_WEIGHT_KG'
          ? 'Por Kilogramo'
          : prod.pricingType === 'BY_WEIGHT_G'
          ? 'Por Gramos'
          : 'Por Pieza / Orden';
      rows.push([
        prod.name,
        prod.category || 'General',
        pricingLabel,
        formatCurrencyMXN(prod.price),
        prod.isAvailable ? 'Disponible' : 'Agotado / Desabasto',
      ]);
    });

  const csvContent = '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const safePeriod = data.periodLabel
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const dateStamp = data.generatedAt.toISOString().slice(0, 10);
  const filename = `Reporte_Ejecutivo_BautistaGo_${safePeriod || 'periodo'}_${dateStamp}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return filename;
}

/**
 * Genera una vista ejecutiva corporativa lista para Guardar como PDF o Imprimir sin bloqueadores de popups.
 */
export async function exportExecutiveReportPdf(input: ExecutiveReportInput): Promise<void> {
  const data = await compileReportData(input);

  const activeProducts = data.products.filter((p) => p.isAvailable && !p.deletedAt);
  const outOfStockProducts = data.products.filter((p) => !p.isAvailable && !p.deletedAt);
  const activeStaff = data.staff.filter((u) => u.isActive !== false && !u.deletedAt);

  const topItemsHtml =
    data.metrics.topItems && data.metrics.topItems.length > 0
      ? data.metrics.topItems
          .map((item, idx) => {
            const prod = data.productsMap[item.productId];
            const name = item.productName || prod?.name || `Producto #${item.productId.slice(0, 6)}`;
            return `
              <tr>
                <td><strong>#${idx + 1}</strong></td>
                <td>${escapeHtml(name)}</td>
                <td>${escapeHtml(prod?.category || 'Carnitas')}</td>
                <td>${prod ? escapeHtml(formatCurrencyMXN(prod.price)) : 'S/D'}</td>
                <td><strong>${escapeHtml(item._sum?.quantity ?? 0)}</strong></td>
              </tr>
            `;
          })
          .join('')
      : `<tr><td colspan="5" style="text-align:center;color:#717783;padding:18px;">No se registran cortes despachados en este rango de fechas.</td></tr>`;

  const ordersHtml =
    data.periodOrders.length > 0
      ? data.periodOrders
          .slice(0, 50)
          .map(
            (o) => `
              <tr>
                <td><strong>#${escapeHtml(o.orderNumber)}</strong></td>
                <td>${escapeHtml(formatDateTimeMX(o.createdAt))}</td>
                <td>${escapeHtml(o.customer?.name || 'Mostrador')}</td>
                <td>${escapeHtml(ORDER_TYPE_LABELS[o.orderType] || o.orderType)}</td>
                <td>${escapeHtml(ORDER_STATUS_LABELS[o.status] || o.status)}</td>
                <td>${escapeHtml(o.driver?.name || '—')}</td>
                <td style="text-align:right;"><strong>${escapeHtml(formatCurrencyMXN(o.total))}</strong></td>
              </tr>
            `
          )
          .join('')
      : `<tr><td colspan="7" style="text-align:center;color:#717783;padding:18px;">Sin comandas registradas en el periodo seleccionado.</td></tr>`;

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Reporte Ejecutivo BautistaGo - ${escapeHtml(data.periodLabel)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1b1c1c;
      margin: 0;
      padding: 28px 32px;
      background: #ffffff;
      font-size: 12px;
      line-height: 1.45;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 3px solid #005dac;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .brand {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .brand span { color: #005dac; }
    .subtitle { color: #414752; font-size: 12px; margin-top: 4px; }
    .meta {
      text-align: right;
      font-size: 11px;
      color: #414752;
    }
    .meta strong { color: #1b1c1c; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 22px;
    }
    .kpi-card {
      border: 1px solid #e5e2e1;
      border-radius: 10px;
      padding: 12px 14px;
      background: #fcf9f8;
    }
    .kpi-label {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      color: #717783;
      letter-spacing: 0.04em;
    }
    .kpi-value {
      font-size: 18px;
      font-weight: 800;
      color: #1b1c1c;
      margin-top: 4px;
    }
    .kpi-note {
      font-size: 10px;
      color: #005dac;
      margin-top: 3px;
      font-weight: 600;
    }
    h2 {
      font-size: 13px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: #005dac;
      margin: 20px 0 8px;
      padding-bottom: 4px;
      border-bottom: 1px solid #e5e2e1;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
      font-size: 11px;
    }
    th {
      background: #f6f3f2;
      color: #414752;
      text-align: left;
      font-weight: 700;
      padding: 8px 10px;
      border-bottom: 1px solid #e5e2e1;
      font-size: 10px;
      text-transform: uppercase;
    }
    td {
      padding: 7px 10px;
      border-bottom: 1px solid #f0eded;
      color: #1b1c1c;
    }
    .summary-strip {
      display: flex;
      gap: 16px;
      background: #f6f3f2;
      border: 1px solid #e5e2e1;
      border-radius: 8px;
      padding: 10px 14px;
      font-size: 11px;
      margin-top: 12px;
    }
    .footer {
      margin-top: 28px;
      padding-top: 12px;
      border-top: 1px solid #e5e2e1;
      display: flex;
      justify-content: space-between;
      color: #717783;
      font-size: 10px;
    }
    @media print {
      body { padding: 12px 16px; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Bautista<span>Go</span> • Reporte Ejecutivo</div>
      <div class="subtitle">Carnitas Bautista — Sucursal Matriz Centro, San Miguel de Allende</div>
    </div>
    <div class="meta">
      <div><strong>Periodo:</strong> ${escapeHtml(data.periodLabel)}</div>
      <div><strong>Rango:</strong> ${escapeHtml(formatDateTimeMX(data.startDate))} — ${escapeHtml(formatDateTimeMX(data.endDate))}</div>
      <div><strong>Emitido:</strong> ${escapeHtml(formatDateTimeMX(data.generatedAt))}</div>
      <div><strong>Generado por:</strong> ${escapeHtml(data.generatedBy)}</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi-card">
      <div class="kpi-label">Ventas Totales</div>
      <div class="kpi-value">${escapeHtml(formatCurrencyMXN(data.metrics.totalSales))}</div>
      <div class="kpi-note">Ingresos del periodo</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Comandas Totales</div>
      <div class="kpi-value">${escapeHtml(data.metrics.totalOrders ?? 0)} pedidos</div>
      <div class="kpi-note">${escapeHtml(data.periodOrders.length)} registros en bitácora</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Ticket Promedio</div>
      <div class="kpi-value">${escapeHtml(formatCurrencyMXN(data.metrics.averageTicket))}</div>
      <div class="kpi-note">Promedio por orden</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Efectivo en Ruta</div>
      <div class="kpi-value" style="color:#b7131a;">${escapeHtml(formatCurrencyMXN(data.transitCash))}</div>
      <div class="kpi-note">${escapeHtml(data.inRouteOrders.length)} repartos en calle</div>
    </div>
  </div>

  <h2>1. Cortes y Productos Más Vendidos</h2>
  <table>
    <thead>
      <tr>
        <th>Posición</th>
        <th>Corte / Platillo</th>
        <th>Categoría</th>
        <th>Precio Vigente</th>
        <th>Unidades / Kg</th>
      </tr>
    </thead>
    <tbody>
      ${topItemsHtml}
    </tbody>
  </table>

  <h2>2. Bitácora de Comandas del Periodo</h2>
  <table>
    <thead>
      <tr>
        <th>Folio</th>
        <th>Fecha / Hora</th>
        <th>Cliente</th>
        <th>Modalidad</th>
        <th>Estado</th>
        <th>Repartidor</th>
        <th style="text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>
      ${ordersHtml}
    </tbody>
  </table>

  <div class="summary-strip">
    <div><strong>Catálogo en Cazo:</strong> ${activeProducts.length} disponibles / ${outOfStockProducts.length} agotados</div>
    <div>•</div>
    <div><strong>Plantilla Activa:</strong> ${activeStaff.length} colaboradores en turno</div>
  </div>

  <div class="footer">
    <span>Documento confidencial de control interno • BautistaGo Admin PWA</span>
    <span>San Miguel de Allende, Guanajuato</span>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 3000);
    }
  }, 250);
}
