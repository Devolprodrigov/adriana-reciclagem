import React, { useState, useMemo } from 'react';
import { History, AlertTriangle, TrendingUp, ArrowUpRight, ArrowDownLeft, Activity, Filter, BarChart2, Package, ShoppingCart, Calendar, X } from 'lucide-react';
import { FinancialRecord, Product } from '../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

interface Props {
  financials: FinancialRecord[];
  products: Product[];
  orders?: any[];
}

const MONTHS_LIST = [
  { key: '01', label: 'Jan' },
  { key: '02', label: 'Fev' },
  { key: '03', label: 'Mar' },
  { key: '04', label: 'Abr' },
  { key: '05', label: 'Mai' },
  { key: '06', label: 'Jun' },
  { key: '07', label: 'Jul' },
  { key: '08', label: 'Ago' },
  { key: '09', label: 'Set' },
  { key: '10', label: 'Out' },
  { key: '11', label: 'Nov' },
  { key: '12', label: 'Dez' },
];

const STOP_WORDS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'EM', 'COM', 'SEM', 'PARA', 'POR', 'KG', 'UN', 'TIPO', 'RECICLAGEM']);

const normalizeText = (text: string): string =>
  (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const getSignificantTokens = (text: string): string[] =>
  normalizeText(text)
    .split(' ')
    .filter(token => token.length >= 2 && !STOP_WORDS.has(token));

const getMaterialFamilyName = (rawName: string): string => {
  const norm = normalizeText(rawName);
  if (norm.includes('PERFIL')) return 'Perfil de Alumínio';
  if (norm.includes('COBRE MEL')) return 'Cobre Mel';
  if (norm.includes('COBRE MISTO')) return 'Cobre Misto';
  if (norm.includes('PAPELAO')) return 'Papelão';
  if (norm.includes('LATINHA')) return 'Latinha';
  if (norm.includes('PANELA')) return 'Panela de Alumínio';
  if (norm.includes('RADIADOR')) return 'Radiador';
  if (norm.includes('MOTOR DE GELADEIRA')) return 'Motor de Geladeira';
  if (norm.includes('ANTIMONIO')) return 'Antimônio';
  return rawName.trim();
};

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

const normalizeDateStr = (rawDate: any): string => {
  if (!rawDate) return '';
  if (typeof rawDate === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(rawDate)) return rawDate.slice(0, 10);
    if (/^\d{2}\/\d{2}\/\d{4}/.test(rawDate)) {
      const [d, m, y] = rawDate.slice(0, 10).split('/');
      return `${y}-${m}-${d}`;
    }
    const parsed = new Date(rawDate);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
    return rawDate;
  }
  if (typeof rawDate?.toDate === 'function') {
    return rawDate.toDate().toISOString().slice(0, 10);
  }
  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    return rawDate.toISOString().slice(0, 10);
  }
  return '';
};

const StatBox = ({ title, value, sub, color, icon: Icon }: any) => (
  <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-md transition-shadow group">
    <div className="flex justify-between items-start mb-4">
      <div className={`p-3 rounded-2xl ${color} bg-opacity-10 text-opacity-100`}>
        <Icon size={20} />
      </div>
      <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{title}</span>
    </div>
    <p className={`text-2xl font-black text-slate-800`}>{value}</p>
    <p className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-tight">{sub}</p>
  </div>
);

const DashboardView: React.FC<Props> = ({ financials, products, orders = [] }) => {
  const [selectedFilter, setSelectedFilter] = useState<'mes_atual' | 'mes_anterior' | 'todos'>('todos');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [isPeriodPanelOpen, setIsPeriodPanelOpen] = useState<boolean>(false);

  const [materialViewMode, setMaterialViewMode] = useState<'top10' | 'bottom10'>('top10');
  const [materialGroupMode, setMaterialGroupMode] = useState<'familia' | 'item'>('familia');
  const [financialMetricMode, setFinancialMetricMode] = useState<'ambos' | 'receita' | 'despesa'>('ambos');
  const [orderMetricMode, setOrderMetricMode] = useState<'ambos' | 'vendas' | 'compras'>('ambos');

  const hasCustomDateRange = Boolean(startDate || endDate);
  const hasSelectedMonths = selectedMonths.length > 0;
  const isCustomFilterActive = hasCustomDateRange || hasSelectedMonths;

  const toggleMonth = (monthKey: string) => {
    setSelectedMonths(prev =>
      prev.includes(monthKey) ? prev.filter(m => m !== monthKey) : [...prev, monthKey].sort()
    );
  };

  const selectAllMonths = () => {
    setSelectedMonths(MONTHS_LIST.map(m => m.key));
  };

  const clearCustomPeriod = () => {
    setStartDate('');
    setEndDate('');
    setSelectedMonths([]);
  };

  const matchesActivePeriod = useMemo(() => {
    const now = new Date();
    const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevYearMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    return (dateStr: string) => {
      if (!dateStr) return false;

      if (isCustomFilterActive) {
        if (startDate && dateStr < startDate) return false;
        if (endDate && dateStr > endDate) return false;

        if (hasSelectedMonths) {
          const parts = dateStr.split('-');
          const monthPart = parts[1];
          if (!monthPart || !selectedMonths.includes(monthPart)) return false;
        }
        return true;
      }

      if (selectedFilter === 'mes_atual') return dateStr.startsWith(currentYearMonth);
      if (selectedFilter === 'mes_anterior') return dateStr.startsWith(prevYearMonth);
      return true;
    };
  }, [selectedFilter, isCustomFilterActive, startDate, endDate, hasSelectedMonths, selectedMonths]);

  const filteredFinancials = useMemo(() => {
    return financials.filter(f => {
      const d = normalizeDateStr(f.date);
      return matchesActivePeriod(d);
    });
  }, [financials, matchesActivePeriod]);

  const filteredOrders = useMemo(() => {
    return orders.filter(o => {
      const statusLower = String(o.status || '').toLowerCase();
      if (statusLower.includes('cancel')) return false;
      const d = normalizeDateStr(o.date || o.createdAt);
      if (!d) return !isCustomFilterActive && selectedFilter === 'todos';
      return matchesActivePeriod(d);
    });
  }, [orders, matchesActivePeriod, isCustomFilterActive, selectedFilter]);

  const stats = useMemo(() => {
    const activeRecords = filteredFinancials.filter(f => (f as any).status !== 'cancelado');

    const revenue = activeRecords
      .filter(f => f.type === 'receita' || f.type === 'entrada')
      .reduce((a, b) => a + Number(b.value), 0);

    const expense = activeRecords
      .filter(f => f.type === 'despesa' || f.type === 'saida')
      .reduce((a, b) => a + Number(b.value), 0);

    const lowStock = products.filter(p => Number(p.stock) <= Number(p.minStock)).length;
    const estimatedNetProfit = revenue > 0 ? (revenue - expense) * 0.85 : 0;

    return { revenue, expense, balance: revenue - expense, lowStock, estimatedNetProfit };
  }, [filteredFinancials, products]);

  // Gráfico 1: Comparativo Financeiro Anual
  const yearlyComparisonData = useMemo(() => {
    const monthsMap: { [key: string]: { name: string; receita: number; despesa: number; saldo: number } } = {
      '01': { name: 'Jan', receita: 0, despesa: 0, saldo: 0 },
      '02': { name: 'Fev', receita: 0, despesa: 0, saldo: 0 },
      '03': { name: 'Mar', receita: 0, despesa: 0, saldo: 0 },
      '04': { name: 'Abr', receita: 0, despesa: 0, saldo: 0 },
      '05': { name: 'Mai', receita: 0, despesa: 0, saldo: 0 },
      '06': { name: 'Jun', receita: 0, despesa: 0, saldo: 0 },
      '07': { name: 'Jul', receita: 0, despesa: 0, saldo: 0 },
      '08': { name: 'Ago', receita: 0, despesa: 0, saldo: 0 },
      '09': { name: 'Set', receita: 0, despesa: 0, saldo: 0 },
      '10': { name: 'Out', receita: 0, despesa: 0, saldo: 0 },
      '11': { name: 'Nov', receita: 0, despesa: 0, saldo: 0 },
      '12': { name: 'Dez', receita: 0, despesa: 0, saldo: 0 },
    };

    const currentYear = new Date().getFullYear().toString();

    financials.forEach(f => {
      if ((f as any).status === 'cancelado') return;
      const dateStr = normalizeDateStr(f.date);
      if (!dateStr) return;
      if (startDate && dateStr < startDate) return;
      if (endDate && dateStr > endDate) return;

      const [year, month] = dateStr.split('-');
      const monthMatches = !hasSelectedMonths || selectedMonths.includes(month);

      if (year === currentYear && monthsMap[month] && monthMatches) {
        const val = Number(f.value) || 0;
        if (f.type === 'receita' || f.type === 'entrada') {
          monthsMap[month].receita += val;
        } else if (f.type === 'despesa' || f.type === 'saida') {
          monthsMap[month].despesa += val;
        }
        monthsMap[month].saldo = monthsMap[month].receita - monthsMap[month].despesa;
      }
    });

    if (hasSelectedMonths) {
      return MONTHS_LIST.filter(m => selectedMonths.includes(m.key)).map(m => monthsMap[m.key]);
    }
    return Object.values(monthsMap);
  }, [financials, startDate, endDate, hasSelectedMonths, selectedMonths]);

  // Gráfico 2: Pedidos de Compra vs Venda Mês a Mês (Ano Atual)
  const yearlyOrdersData = useMemo(() => {
    const monthsMap: { [key: string]: { name: string; vendas: number; compras: number } } = {
      '01': { name: 'Jan', vendas: 0, compras: 0 },
      '02': { name: 'Fev', vendas: 0, compras: 0 },
      '03': { name: 'Mar', vendas: 0, compras: 0 },
      '04': { name: 'Abr', vendas: 0, compras: 0 },
      '05': { name: 'Mai', vendas: 0, compras: 0 },
      '06': { name: 'Jun', vendas: 0, compras: 0 },
      '07': { name: 'Jul', vendas: 0, compras: 0 },
      '08': { name: 'Ago', vendas: 0, compras: 0 },
      '09': { name: 'Set', vendas: 0, compras: 0 },
      '10': { name: 'Out', vendas: 0, compras: 0 },
      '11': { name: 'Nov', vendas: 0, compras: 0 },
      '12': { name: 'Dez', vendas: 0, compras: 0 },
    };

    const currentYear = new Date().getFullYear().toString();

    financials.forEach(f => {
      if ((f as any).status === 'cancelado') return;
      const dateStr = normalizeDateStr(f.date);
      if (!dateStr) return;
      if (startDate && dateStr < startDate) return;
      if (endDate && dateStr > endDate) return;

      const [year, month] = dateStr.split('-');
      const monthMatches = !hasSelectedMonths || selectedMonths.includes(month);

      if (year === currentYear && monthsMap[month] && monthMatches) {
        const desc = normalizeText(f.description || '');
        const type = (f.type || '').toLowerCase();
        const val = Number(f.value) || 0;

        if (type === 'receita' || type === 'entrada' || desc.startsWith('VENDA') || desc.includes('VENDA')) {
          monthsMap[month].vendas += val;
        } else if (type === 'despesa' || type === 'saida' || desc.startsWith('COMPRA') || desc.includes('COMPRA')) {
          monthsMap[month].compras += val;
        }
      }
    });

    if (hasSelectedMonths) {
      return MONTHS_LIST.filter(m => selectedMonths.includes(m.key)).map(m => monthsMap[m.key]);
    }
    return Object.values(monthsMap);
  }, [financials, startDate, endDate, hasSelectedMonths, selectedMonths]);

  // Ranking Top 10 de Materiais Mais Vendidos e Maior Retorno Financeiro
  const materialRankingData = useMemo(() => {
    interface MaterialMetric {
      name: string;
      fullName: string;
      kgOuUnVendidos: number;
      retornoFinanceiro: number;
      qtdVendas: number;
    }

    const materialMap = new Map<string, MaterialMetric>();

    const indexedProducts = products
      .filter(p => p.name && p.name.trim())
      .map(p => {
        const cleanName = p.name.trim().replace(/\s+/g, ' ');
        return {
          product: p,
          name: cleanName,
          normalized: normalizeText(cleanName),
          tokens: getSignificantTokens(cleanName),
        };
      });

    const getBucketName = (rawProductName: string): string => {
      if (materialGroupMode === 'familia') {
        return getMaterialFamilyName(rawProductName);
      }
      return rawProductName.trim().replace(/\s+/g, ' ');
    };

    const getOrCreateMaterial = (rawProductName: string): MaterialMetric => {
      const bucketFull = getBucketName(rawProductName);
      const normKey = normalizeText(bucketFull);
      if (!materialMap.has(normKey)) {
        const shortName = bucketFull.length > 26 ? `${bucketFull.slice(0, 23)}...` : bucketFull;
        materialMap.set(normKey, {
          name: shortName,
          fullName: bucketFull,
          kgOuUnVendidos: 0,
          retornoFinanceiro: 0,
          qtdVendas: 0,
        });
      }
      return materialMap.get(normKey)!;
    };

    const resolveProduct = (text: string): Product | null => {
      const normText = normalizeText(text);
      if (!normText) return null;

      if (normText.includes('PERFIL')) {
        if (normText.includes('COLORIDO')) {
          return (
            indexedProducts.find(p => p.normalized.includes('PERFIL COLORIDO') && p.normalized.includes('RECICLAGEM'))?.product ||
            indexedProducts.find(p => p.normalized.includes('PERFIL COLORIDO'))?.product ||
            null
          );
        }
        return (
          indexedProducts.find(p => p.normalized.includes('PERFIL NATURAL') && p.normalized.includes('LIMPO'))?.product ||
          indexedProducts.find(p => p.normalized.includes('PERFIL NATURAL'))?.product ||
          indexedProducts.find(p => p.normalized.includes('PERFIL'))?.product ||
          null
        );
      }

      const textTokens = new Set(getSignificantTokens(text));
      let bestProd: Product | null = null;
      let bestScore = 0;

      for (const prod of indexedProducts) {
        if (!prod.normalized) continue;

        if (normText.includes(prod.normalized)) {
          const score = 100 + prod.normalized.length;
          if (score > bestScore) {
            bestScore = score;
            bestProd = prod.product;
          }
          continue;
        }

        if (prod.tokens.length >= 2) {
          const allTokensPresent = prod.tokens.every(t => textTokens.has(t));
          if (allTokensPresent) {
            const score = 60 + prod.tokens.join('').length;
            if (score > bestScore) {
              bestScore = score;
              bestProd = prod.product;
            }
          }
        }
      }

      return bestProd;
    };

    // 1. Lê vendas registradas no `financials` (onde o `OrdersView` grava `itemsSnapshot` e `type: 'receita'` / `VENDA - ...`)
    filteredFinancials.forEach(f => {
      if ((f as any).status === 'cancelado') return;

      const desc = (f.description || '').trim();
      const cat = (f.category || '').trim();
      const typeNorm = normalizeText(String(f.type || ''));
      const descNorm = normalizeText(desc);

      const isSale =
        typeNorm === 'RECEITA' ||
        typeNorm === 'ENTRADA' ||
        descNorm.startsWith('VENDA') ||
        descNorm.includes('VENDA');

      if (!isSale) return;

      const itemsSnapshot = (f as any).itemsSnapshot;
      if (Array.isArray(itemsSnapshot) && itemsSnapshot.length > 0) {
        itemsSnapshot.forEach((item: any) => {
          const rawItemName = item.productName || item.name || item.material || '';
          const matchedProd = resolveProduct(rawItemName);
          const resolvedName = matchedProd?.name || rawItemName.trim();
          if (!resolvedName) return;

          const qty = Number(item.quantity ?? 0) || 0;
          const unitPrice = Number(item.customPrice ?? item.price ?? 0) || 0;
          const itemTotal = qty * unitPrice > 0 ? qty * unitPrice : Number(f.value) / itemsSnapshot.length;

          const entry = getOrCreateMaterial(resolvedName);
          entry.kgOuUnVendidos += qty;
          entry.retornoFinanceiro += itemTotal || 0;
          entry.qtdVendas += 1;
        });
      } else {
        const matchedProd = resolveProduct(`${desc} ${cat}`);
        const resolvedName = matchedProd?.name || (normalizeText(`${desc} ${cat}`).includes('PERFIL') ? 'Perfil Natural limpo' : null);
        if (!resolvedName) return;

        const val = Number(f.value) || 0;
        const qtySaved = Number((f as any).totalQtySaved ?? 0) || 0;
        const entry = getOrCreateMaterial(resolvedName);
        entry.kgOuUnVendidos += qtySaved;
        entry.retornoFinanceiro += val;
        entry.qtdVendas += 1;
      }
    });

    // 2. Caso exista coleção `orders` passada externamente, soma também
    filteredOrders.forEach((order: any) => {
      const items = Array.isArray(order.items) ? order.items : [];
      items.forEach((item: any) => {
        const rawName = item.productName || item.name || '';
        const matchedProd = resolveProduct(rawName);
        const resolvedName = matchedProd?.name || rawName.trim();
        if (!resolvedName) return;

        const qty = Number(item.quantity ?? 0) || 0;
        const price = Number(item.customPrice ?? item.price ?? 0) || 0;
        const entry = getOrCreateMaterial(resolvedName);
        entry.kgOuUnVendidos += qty;
        entry.retornoFinanceiro += qty * price;
        entry.qtdVendas += 1;
      });
    });

    const list = Array.from(materialMap.values()).filter(
      m => m.retornoFinanceiro > 0 || m.kgOuUnVendidos > 0 || m.qtdVendas > 0
    );

    const sortedMostSold = [...list].sort((a, b) => {
      if (b.retornoFinanceiro !== a.retornoFinanceiro) {
        return b.retornoFinanceiro - a.retornoFinanceiro;
      }
      return b.kgOuUnVendidos - a.kgOuUnVendidos;
    });

    if (materialViewMode === 'top10') {
      return sortedMostSold.slice(0, 10);
    }

    const sortedLeastSold = [...list].sort((a, b) => {
      if (a.retornoFinanceiro !== b.retornoFinanceiro) {
        return a.retornoFinanceiro - b.retornoFinanceiro;
      }
      return a.kgOuUnVendidos - b.kgOuUnVendidos;
    });

    return sortedLeastSold.slice(0, 10);
  }, [products, filteredFinancials, filteredOrders, materialViewMode, materialGroupMode]);

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (startDate || endDate) {
      const ini = startDate ? new Date(startDate + 'T12:00:00').toLocaleDateString('pt-BR') : 'Início';
      const fim = endDate ? new Date(endDate + 'T12:00:00').toLocaleDateString('pt-BR') : 'Hoje';
      parts.push(`${ini} até ${fim}`);
    }
    if (hasSelectedMonths) {
      const labels = MONTHS_LIST.filter(m => selectedMonths.includes(m.key)).map(m => m.label);
      parts.push(`${selectedMonths.length} ${selectedMonths.length === 1 ? 'mês' : 'meses'}: ${labels.join(', ')}`);
    }
    return parts.join(' • ');
  }, [startDate, endDate, hasSelectedMonths, selectedMonths]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end mb-8 gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-800 tracking-tight leading-none">ADRIANA RECICLAGEM</h2>
          <p className="text-slate-400 font-bold text-xs uppercase tracking-widest mt-2">Painel de Gestão e Inteligência Operacional</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-white border border-slate-100 p-1.5 rounded-2xl flex flex-wrap items-center gap-1 shadow-sm">
            <Filter size={14} className="text-slate-400 ml-2 mr-1" />
            <button
              onClick={() => {
                clearCustomPeriod();
                setSelectedFilter('todos');
              }}
              className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${!isCustomFilterActive && selectedFilter === 'todos' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              Geral
            </button>
            <button
              onClick={() => {
                clearCustomPeriod();
                setSelectedFilter('mes_atual');
              }}
              className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${!isCustomFilterActive && selectedFilter === 'mes_atual' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              Mês Atual
            </button>
            <button
              onClick={() => {
                clearCustomPeriod();
                setSelectedFilter('mes_anterior');
              }}
              className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${!isCustomFilterActive && selectedFilter === 'mes_anterior' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              Mês Anterior
            </button>

            <button
              onClick={() => setIsPeriodPanelOpen(prev => !prev)}
              className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all flex items-center gap-1.5 ${isCustomFilterActive || isPeriodPanelOpen ? 'bg-indigo-600 text-white shadow-md' : 'text-indigo-600 bg-indigo-50/70 hover:bg-indigo-100'}`}
            >
              <Calendar size={13} />
              Período e Meses
              {hasSelectedMonths && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-md bg-white/20 text-[9px] font-black">
                  {selectedMonths.length}m
                </span>
              )}
            </button>
          </div>

          <div className="bg-white border border-slate-100 px-6 py-3 rounded-2xl flex items-center gap-3 shadow-sm">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
              <Activity size={16} />
            </div>
            <div>
              <p className="text-[8px] font-black uppercase tracking-widest text-slate-400">Status do Sistema</p>
              <p className="text-xs font-bold text-slate-700">Conectado ao Firestore</p>
            </div>
          </div>
        </div>
      </div>

      {/* PAINEL COMBINADO: INTERVALO DE DATAS + SELEÇÃO SIMULTÂNEA DE 1 A 12 MESES */}
      {(isPeriodPanelOpen || isCustomFilterActive) && (
        <div className="bg-white rounded-[2rem] p-6 border border-indigo-100 shadow-sm space-y-5 animate-in fade-in duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                <Calendar size={16} />
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                  Filtro Combinado por Datas e Meses (1 a 12)
                </h4>
                <p className="text-[11px] font-bold text-slate-400">
                  {activeFilterSummary
                    ? `Ativo: ${activeFilterSummary}`
                    : 'Escolha um intervalo de datas e marque um ou mais meses ao mesmo tempo'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={selectAllMonths}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase transition-colors"
              >
                Todos os 12 Meses
              </button>
              {isCustomFilterActive && (
                <button
                  type="button"
                  onClick={clearCustomPeriod}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-[10px] font-black uppercase transition-colors flex items-center gap-1"
                >
                  <X size={12} /> Limpar Filtro
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">
                  Data Inicial
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">
                  Data Final
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="lg:col-span-8 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                  Meses Selecionados ({selectedMonths.length}/12)
                </span>
                {hasSelectedMonths && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonths([])}
                    className="text-[10px] font-black text-indigo-600 hover:underline uppercase"
                  >
                    Desmarcar meses
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-12 gap-1.5">
                {MONTHS_LIST.map(m => {
                  const active = selectedMonths.includes(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => toggleMonth(m.key)}
                      className={`py-2 rounded-xl text-[10px] font-black uppercase transition-all ${
                        active
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
        <StatBox title="Receita Bruta" value={formatCurrency(stats.revenue)} sub="Total acumulado" color="bg-emerald-500 text-emerald-600" icon={ArrowUpRight} />
        <StatBox title="Gastos Operacionais" value={formatCurrency(stats.expense)} sub="Custos de compra" color="bg-rose-500 text-rose-600" icon={ArrowDownLeft} />
        <StatBox title="Saldo em Caixa" value={formatCurrency(stats.balance)} sub="Disponível real" color="bg-indigo-500 text-indigo-600" icon={TrendingUp} />
        <StatBox title="Lucro Líquido Est." value={formatCurrency(stats.estimatedNetProfit)} sub="Margem real aprox." color="bg-teal-500 text-teal-600" icon={BarChart2} />

        <div className="bg-slate-900 p-6 rounded-[2rem] text-white shadow-xl shadow-slate-200">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 rounded-2xl bg-amber-500 text-white">
              <AlertTriangle size={20} />
            </div>
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Estoque</span>
          </div>
          <p className="text-2xl font-black text-amber-400">{stats.lowStock} Alertas</p>
          <p className="text-[10px] font-bold text-slate-500 mt-1 uppercase tracking-tight">Itens abaixo do mínimo</p>
        </div>
      </div>

      {/* GRID DE GRÁFICOS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

        {/* GRÁFICO 1: COMPARATIVO ANUAL (FINANCEIRO) */}
        <div className="bg-white rounded-[2.5rem] p-8 border border-slate-100 shadow-sm flex flex-col justify-between">
           <div>
             <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-3">
                <h3 className="font-black text-slate-800 flex items-center gap-2 uppercase text-sm tracking-tight">
                  <TrendingUp size={20} className="text-indigo-600"/> Comparativo Anual (Custos e Ganhos)
                </h3>

                <div className="bg-slate-50 p-1 rounded-xl flex items-center gap-1 border border-slate-100">
                  <button onClick={() => setFinancialMetricMode('ambos')} className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${financialMetricMode === 'ambos' ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}>Ambos</button>
                  <button onClick={() => setFinancialMetricMode('receita')} className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${financialMetricMode === 'receita' ? 'bg-emerald-600 text-white' : 'text-slate-500'}`}>Ganhos</button>
                  <button onClick={() => setFinancialMetricMode('despesa')} className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${financialMetricMode === 'despesa' ? 'bg-rose-600 text-white' : 'text-slate-500'}`}>Custos</button>
                </div>
             </div>
             <p className="text-xs text-slate-400 font-bold mb-4 uppercase tracking-wider">Evolução financeira mês a mês no ano atual</p>
           </div>

           <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearlyComparisonData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 11, fontWeight: 700, fill: '#94a3b8'}} />
                  <YAxis axisLine={false} tickLine={false} tick={{fontSize: 11, fontWeight: 700, fill: '#94a3b8'}} tickFormatter={(val) => `R$ ${val / 1000}k`} />
                  <Tooltip cursor={{fill: 'transparent'}} contentStyle={{borderRadius: '1rem', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}} formatter={(val: any) => formatCurrency(Number(val))} />
                  <Legend wrapperStyle={{fontSize: '11px', fontWeight: 'bold', paddingTop: '15px'}} />
                  {(financialMetricMode === 'ambos' || financialMetricMode === 'receita') && (
                    <Bar dataKey="receita" name="Ganhos (R$)" fill="#10b981" radius={[8, 8, 0, 0]} barSize={22} />
                  )}
                  {(financialMetricMode === 'ambos' || financialMetricMode === 'despesa') && (
                    <Bar dataKey="despesa" name="Custos (R$)" fill="#f43f5e" radius={[8, 8, 0, 0]} barSize={22} />
                  )}
                </BarChart>
              </ResponsiveContainer>
           </div>
        </div>

        {/* GRÁFICO 2: PEDIDOS DE COMPRA VS VENDA (ANUAL) */}
        <div className="bg-white rounded-[2.5rem] p-8 border border-slate-100 shadow-sm flex flex-col justify-between">
           <div>
             <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-3">
                <h3 className="font-black text-slate-800 flex items-center gap-2 uppercase text-sm tracking-tight">
                  <ShoppingCart size={20} className="text-indigo-600"/> Pedidos Compra x Venda (Anual)
                </h3>

                <div className="bg-slate-50 p-1 rounded-xl flex items-center gap-1 border border-slate-100">
                  <button onClick={() => setOrderMetricMode('ambos')} className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${orderMetricMode === 'ambos' ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}>Ambos</button>
                  <button onClick={() => setOrderMetricMode('vendas')} className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${orderMetricMode === 'vendas' ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}>Vendas</button>
                  <button onClick={() => setOrderMetricMode('compras')} className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${orderMetricMode === 'compras' ? 'bg-amber-500 text-white' : 'text-slate-500'}`}>Compras</button>
                </div>
             </div>
             <p className="text-xs text-slate-400 font-bold mb-4 uppercase tracking-wider">Volume de pedidos de compra e venda mês a mês</p>
           </div>

           <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearlyOrdersData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 11, fontWeight: 700, fill: '#94a3b8'}} />
                  <YAxis axisLine={false} tickLine={false} tick={{fontSize: 11, fontWeight: 700, fill: '#94a3b8'}} tickFormatter={(val) => `R$ ${val / 1000}k`} />
                  <Tooltip cursor={{fill: 'transparent'}} contentStyle={{borderRadius: '1rem', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}} formatter={(val: any) => formatCurrency(Number(val))} />
                  <Legend wrapperStyle={{fontSize: '11px', fontWeight: 'bold', paddingTop: '15px'}} />
                  {(orderMetricMode === 'ambos' || orderMetricMode === 'vendas') && (
                    <Bar dataKey="vendas" name="Vendas (R$)" fill="#4f46e5" radius={[8, 8, 0, 0]} barSize={22} />
                  )}
                  {(orderMetricMode === 'ambos' || orderMetricMode === 'compras') && (
                    <Bar dataKey="compras" name="Compras (R$)" fill="#f59e0b" radius={[8, 8, 0, 0]} barSize={22} />
                  )}
                </BarChart>
              </ResponsiveContainer>
           </div>
        </div>

      </div>

      {/* GRÁFICO 3: TOP 10 MATERIAIS MAIS VENDIDOS E RETORNO FINANCEIRO */}
      <div className="bg-white rounded-[2.5rem] p-8 border border-slate-100 shadow-sm flex flex-col justify-between">
         <div>
           <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-3">
              <h3 className="font-black text-slate-800 flex items-center gap-2 uppercase text-sm tracking-tight">
                <Package size={20} className="text-indigo-600"/> Top 10 Materiais Mais Vendidos
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                <div className="bg-slate-50 p-1 rounded-xl flex items-center gap-1 border border-slate-100">
                  <button
                    onClick={() => setMaterialGroupMode('familia')}
                    className={`px-3 py-2 rounded-lg text-[10px] font-black uppercase transition-all ${materialGroupMode === 'familia' ? 'bg-slate-800 text-white' : 'text-slate-500'}`}
                  >
                    Por Família (Ex: Perfil)
                  </button>
                  <button
                    onClick={() => setMaterialGroupMode('item')}
                    className={`px-3 py-2 rounded-lg text-[10px] font-black uppercase transition-all ${materialGroupMode === 'item' ? 'bg-slate-800 text-white' : 'text-slate-500'}`}
                  >
                    Por Item
                  </button>
                </div>

                <div className="bg-slate-50 p-1 rounded-xl flex items-center gap-1 border border-slate-100">
                  <button onClick={() => setMaterialViewMode('top10')} className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase transition-all ${materialViewMode === 'top10' ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}>Top 10 Mais</button>
                  <button onClick={() => setMaterialViewMode('bottom10')} className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase transition-all ${materialViewMode === 'bottom10' ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}>Top 10 Menos</button>
                </div>
              </div>
           </div>
           <p className="text-xs text-slate-400 font-bold mb-6 uppercase tracking-wider">
             {materialViewMode === 'top10'
               ? 'Top 10 materiais realmente mais vendidos com maior retorno financeiro'
               : 'Top 10 materiais com menor volume de venda e retorno financeiro'}
           </p>
         </div>

         <div className="h-[460px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={materialRankingData} layout="vertical" margin={{ top: 10, right: 30, left: 20, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" axisLine={false} tickLine={false} tick={{fontSize: 11, fontWeight: 700, fill: '#94a3b8'}} tickFormatter={(val) => `R$ ${val / 1000}k`} />
                <YAxis type="category" dataKey="name" width={205} axisLine={false} tickLine={false} tick={{fontSize: 11, fontWeight: 700, fill: '#475569'}} />
                <Tooltip
                  cursor={{fill: 'transparent'}}
                  contentStyle={{borderRadius: '1rem', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}}
                  formatter={(val: any, _name: any, item: any) => {
                    const payload = item?.payload;
                    const vendidosLabel = `${Number(payload?.kgOuUnVendidos || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg`;
                    const vendasLabel = `${Number(payload?.qtdVendas || 0)} vendas`;
                    return [
                      `${formatCurrency(Number(val))} (${vendidosLabel} • ${vendasLabel})`,
                      `Retorno Financeiro — ${payload?.fullName || ''}`,
                    ];
                  }}
                />
                <Bar dataKey="retornoFinanceiro" name="Retorno Financeiro (R$)" fill={materialViewMode === 'top10' ? '#4f46e5' : '#f59e0b'} radius={[0, 8, 8, 0]} barSize={22} />
              </BarChart>
            </ResponsiveContainer>
         </div>
      </div>

      {/* ÚLTIMOS LANÇAMENTOS */}
      <div className="bg-white rounded-[2.5rem] p-8 border border-slate-100 shadow-sm">
        <h3 className="font-black text-slate-800 mb-6 flex items-center gap-2 uppercase text-sm tracking-tight"><History size={20} className="text-indigo-600"/> Últimos Lançamentos Filtrados</h3>
        <div className="space-y-3 max-h-[300px] overflow-y-auto custom-scrollbar pr-2">
          {filteredFinancials.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-xs font-bold text-slate-300 uppercase tracking-widest">Nenhuma movimentação neste período</p>
            </div>
          ) : (
            filteredFinancials.slice(0, 5).map(f => (
              <div key={f.id} className="flex justify-between items-center p-4 bg-slate-50 rounded-2xl border border-transparent hover:border-indigo-100 transition-all">
                <div>
                  <p className="font-black text-slate-700 text-xs uppercase">{f.description || 'Lançamento sem título'}</p>
                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tighter">
                    {f.category} • {f.date ? new Date(f.date + 'T12:00:00').toLocaleDateString('pt-BR') : '-'}
                  </p>
                </div>
                <div className="text-right">
                  <span className={`text-xs font-black ${f.type === 'receita' || f.type === 'entrada' ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {f.type === 'receita' || f.type === 'entrada' ? '+' : '-'} {formatCurrency(f.value)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardView;
