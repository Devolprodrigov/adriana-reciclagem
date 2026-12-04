import React, { useState, useMemo } from 'react';
import {
  Search, Scale, ArrowUp, ArrowDown, Plus, RotateCcw,
  Lock, AlertTriangle, X, CheckCircle2, Layers
} from 'lucide-react';
import { Product } from '../types';
import { db } from '../firebase';
import { collection, addDoc, doc, updateDoc, increment, writeBatch } from 'firebase/firestore';

interface Props {
  products: Product[];
  notify: (m: string) => void;
}

const RESET_PASSWORD = 'Sesmt@2017';

const EstoqueView: React.FC<Props> = ({ products, notify }) => {
  const [q, setQ] = useState('');
  const [stockFilter, setStockFilter] = useState<'todos' | 'baixo' | 'negativo'>('todos');
  const [showModal, setShowModal] = useState(false);
  const [weights, setWeights] = useState<{ [key: string]: string }>({});
  const [isSaving, setIsSaving] = useState(false);

  // Estados para o modal de Zerar Estoque com senha
  const [resetTarget, setResetTarget] = useState<{ mode: 'all' } | { mode: 'single'; product: Product } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  const formatStock = (val: number | undefined) => {
    if (val === undefined || isNaN(val)) return '0.00';
    return Number(val).toFixed(2);
  };

  const summary = useMemo(() => {
    const totalItems = products.length;
    const lowStockCount = products.filter(p => Number(p.stock) <= Number(p.minStock)).length;
    const negativeCount = products.filter(p => Number(p.stock) < 0).length;
    const totalPositiveKg = products.reduce((acc, p) => {
      const s = Number(p.stock) || 0;
      return s > 0 ? acc + s : acc;
    }, 0);

    return { totalItems, lowStockCount, negativeCount, totalPositiveKg };
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products
      .filter(p => {
        const matchesSearch =
          (p.name || '').toLowerCase().includes(q.toLowerCase()) ||
          (p.code || '').toLowerCase().includes(q.toLowerCase());
        if (!matchesSearch) return false;

        const currentStock = Number(p.stock) || 0;
        const minStock = Number(p.minStock) || 0;

        if (stockFilter === 'baixo') return currentStock <= minStock;
        if (stockFilter === 'negativo') return currentStock < 0;
        return true;
      })
      .sort((a, b) => (a.name || '').localeCompare(b.name || 'pt-BR'));
  }, [products, q, stockFilter]);

  // --- ATUALIZAR PESO RÁPIDO (CARD: SOMAR OU SUBTRAIR) ---
  const handleAdjustStock = async (productId: string, direction: 1 | -1) => {
    const weightValue = weights[productId];
    const numericWeight = Number(weightValue);

    if (!weightValue || isNaN(numericWeight) || numericWeight <= 0) {
      notify("Insira um peso válido!");
      return;
    }

    try {
      const productRef = doc(db, 'products', productId);
      await updateDoc(productRef, {
        stock: increment(numericWeight * direction),
        updatedAt: new Date().toISOString()
      });
      notify(
        direction === 1
          ? `+${numericWeight.toFixed(2)}kg adicionados!`
          : `-${numericWeight.toFixed(2)}kg descontados!`
      );
      setWeights(prev => ({ ...prev, [productId]: '' }));
    } catch (error: any) {
      console.error("Erro ao salvar peso:", error);
      notify("Erro: " + (error.message || "Falha na conexão"));
    }
  };

  // --- ABRIR MODAL DE ZERAR ESTOQUE ---
  const openResetModal = (target: { mode: 'all' } | { mode: 'single'; product: Product }) => {
    setResetTarget(target);
    setPasswordInput('');
    setPasswordError('');
  };

  const closeResetModal = () => {
    if (isResetting) return;
    setResetTarget(null);
    setPasswordInput('');
    setPasswordError('');
  };

  // --- CONFIRMAR E EXECUTAR ZERAMENTO COM VALIDAÇÃO DE SENHA ---
  const handleConfirmResetStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || isResetting) return;

    if (passwordInput !== RESET_PASSWORD) {
      setPasswordError("Senha incorreta! Acesso negado para zerar o estoque.");
      return;
    }

    setIsResetting(true);
    setPasswordError('');

    try {
      const nowIso = new Date().toISOString();

      if (resetTarget.mode === 'single') {
        const productRef = doc(db, 'products', resetTarget.product.id);
        await updateDoc(productRef, {
          stock: 0,
          updatedAt: nowIso
        });
        notify(`Estoque de "${resetTarget.product.name}" zerado com sucesso!`);
      } else {
        const nonZeroProducts = products.filter(p => Number(p.stock) !== 0);

        if (nonZeroProducts.length === 0) {
          notify("Todos os materiais já estão com estoque zerado.");
          setIsResetting(false);
          closeResetModal();
          return;
        }

        // Divide em lotes de até 450 documentos para respeitar o limite de 500 operações do Firestore
        const chunkSize = 450;
        for (let i = 0; i < nonZeroProducts.length; i += chunkSize) {
          const chunk = nonZeroProducts.slice(i, i + chunkSize);
          const batch = writeBatch(db);
          chunk.forEach(p => {
            const productRef = doc(db, 'products', p.id);
            batch.update(productRef, {
              stock: 0,
              updatedAt: nowIso
            });
          });
          await batch.commit();
        }

        notify(`Estoque geral zerado (${nonZeroProducts.length} itens atualizados)!`);
      }

      setIsResetting(false);
      closeResetModal();
    } catch (error: any) {
      console.error("Erro ao zerar estoque:", error);
      setPasswordError("Falha ao atualizar no banco: " + (error.message || "Tente novamente"));
      setIsResetting(false);
    }
  };

  // --- SALVAR NOVO MATERIAL (MODAL) ---
  const handleSaveNewItem = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSaving) return;

    setIsSaving(true);

    try {
      const fd = new FormData(e.currentTarget);

      const data = {
        code: (fd.get('code') as string || '').toUpperCase(),
        name: (fd.get('name') as string || '').toUpperCase(),
        category: fd.get('category') as string,
        costPrice: Number(fd.get('costPrice')) || 0,
        sellPrice: Number(fd.get('sellPrice')) || 0,
        stock: Number(fd.get('stock')) || 0,
        minStock: Number(fd.get('minStock')) || 0,
        unit: 'KG',
        createdAt: new Date().toISOString()
      };

      await addDoc(collection(db, 'products'), data);

      notify("Material adicionado com sucesso!");
      setShowModal(false);
    } catch (error: any) {
      console.error("ERRO NO FIREBASE:", error);
      alert("FALHA AO GRAVAR: " + (error.message || "Verifique as Rules do Firebase"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* CABEÇALHO E AÇÕES */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div>
          <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Monitor de Estoque</h3>
          <p className="text-xs font-bold text-slate-400 tracking-widest uppercase">Adriana Reciclagem</p>
        </div>

        <div className="flex flex-wrap gap-3 w-full xl:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Pesquisar material ou código..."
              className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-2xl font-bold text-sm outline-none focus:ring-2 ring-indigo-500 transition-all"
            />
          </div>

          <button
            type="button"
            onClick={() => openResetModal({ mode: 'all' })}
            className="bg-rose-50 text-rose-600 border border-rose-200 px-5 py-3 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:bg-rose-600 hover:text-white transition-all"
          >
            <RotateCcw size={16} /> Zerar Estoque
          </button>

          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="bg-indigo-600 text-white px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all"
          >
            <Plus size={18} /> Novo Item
          </button>
        </div>
      </div>

      {/* RESUMO E FILTROS RÁPIDOS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Peso Total em Pátio</p>
            <p className="text-xl font-black text-slate-800 mt-1">{formatStock(summary.totalPositiveKg)} KG</p>
          </div>
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
            <Layers size={20} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Abaixo do Mínimo</p>
            <p className="text-xl font-black text-amber-600 mt-1">{summary.lowStockCount} itens</p>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl">
            <AlertTriangle size={20} />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Saldos Negativos</p>
            <p className="text-xl font-black text-rose-600 mt-1">{summary.negativeCount} itens</p>
          </div>
          <div className="flex gap-1 bg-slate-50 p-1 rounded-xl border border-slate-100">
            <button
              type="button"
              onClick={() => setStockFilter('todos')}
              className={`px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase ${stockFilter === 'todos' ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => setStockFilter('baixo')}
              className={`px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase ${stockFilter === 'baixo' ? 'bg-amber-500 text-white' : 'text-slate-500'}`}
            >
              Baixo
            </button>
            <button
              type="button"
              onClick={() => setStockFilter('negativo')}
              className={`px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase ${stockFilter === 'negativo' ? 'bg-rose-600 text-white' : 'text-slate-500'}`}
            >
              Negativo
            </button>
          </div>
        </div>
      </div>

      {/* GRID DE MATERIAIS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {filteredProducts.map(p => {
          const isLow = Number(p.stock) <= Number(p.minStock);
          return (
            <div
              key={p.id}
              className={`bg-white p-7 rounded-[2.5rem] border ${isLow ? 'border-rose-100 bg-rose-50/20' : 'border-slate-100'} shadow-sm flex flex-col items-center transition-all hover:shadow-md relative group`}
            >
              {/* Botão individual para zerar apenas este material (também exige senha) */}
              <button
                type="button"
                title="Zerar estoque deste item"
                onClick={() => openResetModal({ mode: 'single', product: p })}
                className="absolute top-5 right-5 p-2 rounded-xl text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition-colors"
              >
                <RotateCcw size={15} />
              </button>

              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 ${isLow ? 'bg-rose-100 text-rose-600' : 'bg-slate-50 text-indigo-600'}`}>
                <Scale size={28} />
              </div>

              <h4 className="font-black text-slate-800 uppercase text-center text-sm line-clamp-1 px-2">{p.name}</h4>
              <p className="text-[10px] font-bold text-slate-400 mb-5">{p.code}</p>

              {/* PESO EXIBIDO COM 2 CASAS DECIMAIS FIXAS */}
              <p className={`text-3xl font-black mb-5 ${isLow ? 'text-rose-600' : 'text-slate-800'}`}>
                {formatStock(p.stock)}
                <span className="text-xs ml-1 opacity-40 uppercase">{p.unit || 'KG'}</span>
              </p>

              <div className="w-full flex gap-2">
                <input
                  type="number"
                  step="0.01"
                  placeholder="KG"
                  value={weights[p.id] || ''}
                  onChange={(e) => setWeights({ ...weights, [p.id]: e.target.value })}
                  className="flex-1 min-w-0 bg-slate-50 rounded-xl py-3 text-center font-black outline-none border border-slate-100 focus:ring-2 ring-indigo-500 text-sm"
                />
                <button
                  type="button"
                  title="Adicionar peso"
                  onClick={() => handleAdjustStock(p.id, 1)}
                  className="p-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 shadow-lg shadow-indigo-50 transition-colors"
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  type="button"
                  title="Descontar peso"
                  onClick={() => handleAdjustStock(p.id, -1)}
                  className="p-3 bg-slate-100 text-slate-600 rounded-xl hover:bg-rose-600 hover:text-white transition-colors"
                >
                  <ArrowDown size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL DE VALIDAÇÃO POR SENHA PARA ZERAR ESTOQUE */}
      {resetTarget && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-6">
          <div className="bg-white w-full max-w-md rounded-[2.5rem] p-8 shadow-2xl animate-in zoom-in-95 relative">
            <button
              type="button"
              onClick={closeResetModal}
              disabled={isResetting}
              className="absolute top-6 right-6 p-2 text-slate-400 hover:text-slate-700 rounded-xl"
            >
              <X size={20} />
            </button>

            <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-5">
              <Lock size={28} />
            </div>

            <div className="text-center space-y-2 mb-6">
              <h2 className="text-xl font-black uppercase tracking-tight text-slate-800">
                {resetTarget.mode === 'all' ? 'Zerar Todo o Estoque' : 'Zerar Estoque do Item'}
              </h2>
              <p className="text-xs font-bold text-slate-500">
                {resetTarget.mode === 'all'
                  ? `Esta ação irá definir o saldo de todos os ${products.length} materiais para 0.00 KG.`
                  : `Esta ação irá zerar o saldo de "${resetTarget.product.name}" (atual: ${formatStock(resetTarget.product.stock)} KG).`}
              </p>
            </div>

            <form onSubmit={handleConfirmResetStock} className="space-y-4">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                  Senha de Autorização
                </label>
                <input
                  type="password"
                  autoFocus
                  required
                  value={passwordInput}
                  onChange={e => {
                    setPasswordInput(e.target.value);
                    if (passwordError) setPasswordError('');
                  }}
                  placeholder="Digite a senha de liberação..."
                  className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-sm outline-none focus:ring-2 ring-rose-500"
                />
                {passwordError && (
                  <p className="text-xs font-black text-rose-600 mt-2">{passwordError}</p>
                )}
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeResetModal}
                  disabled={isResetting}
                  className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-200 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isResetting || !passwordInput}
                  className="flex-1 py-4 bg-rose-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-lg shadow-rose-100 hover:bg-rose-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                >
                  <CheckCircle2 size={16} />
                  {isResetting ? 'Zerando...' : 'Confirmar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL NOVO MATERIAL */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-6">
          <div className="bg-white w-full max-w-lg rounded-[2.5rem] p-10 shadow-2xl animate-in zoom-in-95">
            <h2 className="text-2xl font-black mb-8 uppercase tracking-tighter text-slate-800">Novo Material</h2>
            <form onSubmit={handleSaveNewItem} className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <input name="name" placeholder="NOME DO MATERIAL" required className="w-full p-4 bg-slate-50 rounded-2xl font-bold uppercase outline-none focus:ring-2 ring-indigo-500" />
              </div>
              <input name="code" placeholder="CÓDIGO/SKU" required className="p-4 bg-slate-50 rounded-2xl font-bold uppercase outline-none focus:ring-2 ring-indigo-500" />
              <select name="category" className="p-4 bg-slate-50 rounded-2xl font-bold outline-none">
                <option value="Metais">Metais</option>
                <option value="Plásticos">Plásticos</option>
                <option value="Papelão">Papelão</option>
                <option value="Outros">Outros</option>
              </select>
              <input name="costPrice" type="number" step="0.01" placeholder="CUSTO R$" required className="p-4 bg-slate-50 rounded-2xl font-bold outline-none" />
              <input name="sellPrice" type="number" step="0.01" placeholder="VENDA R$" required className="p-4 bg-slate-50 rounded-2xl font-bold outline-none" />
              <input name="stock" type="number" step="0.01" placeholder="ESTOQUE INICIAL" className="p-4 bg-slate-50 rounded-2xl font-bold outline-none" />
              <input name="minStock" type="number" step="0.01" placeholder="ESTOQUE MÍNIMO" className="p-4 bg-slate-50 rounded-2xl font-bold outline-none" />

              <button
                type="submit"
                disabled={isSaving}
                className="col-span-2 py-5 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs mt-4 shadow-xl shadow-indigo-100 hover:bg-indigo-700 disabled:opacity-50 transition-all"
              >
                {isSaving ? 'PROCESSANDO...' : 'CONFIRMAR CADASTRO'}
              </button>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="col-span-2 text-slate-300 font-bold text-[10px] uppercase hover:text-slate-500 transition-colors"
              >
                Cancelar
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

EstoqueView.displayName = "EstoqueView";

export default EstoqueView;
