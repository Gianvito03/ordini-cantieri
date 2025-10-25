import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

// Legge URL e KEY salvate nel browser
function loadConfig() {
  return {
    url: localStorage.getItem('sb_url') || '',
    key: localStorage.getItem('sb_key') || '',
  };
}
function saveConfig(url, key) {
  localStorage.setItem('sb_url', url);
  localStorage.setItem('sb_key', key);
}
function makeSB(url, key) {
  try {
    if (url && key) return createClient(url, key);
  } catch (e) {}
  return null;
}

const UOM_DECIMAL = new Set(['m', 'kg']);
function cx(...a) {
  return a.filter(Boolean).join(' ');
}

function Button({ children, variant = 'primary', ...p }) {
  const base = 'px-4 py-2 rounded-xl text-sm';
  const map = {
    primary: 'bg-black text-white',
    ghost: 'border border-gray-300',
    danger: 'bg-red-600 text-white',
  };
  return (
    <button {...p} className={cx(base, map[variant], p.className)}>
      {children}
    </button>
  );
}

function Input({ label, ...props }) {
  return (
    <label className="block mb-3">
      <span className="text-sm text-gray-600">{label}</span>
      <input
        {...props}
        className={cx('mt-1 w-full border rounded-lg p-2', props.className)}
      />
    </label>
  );
}

function Section({ title, children, actions }) {
  return (
    <div className="max-w-3xl mx-auto my-6 p-4 rounded-2xl shadow bg-white">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        <div className="flex gap-2">{actions}</div>
      </div>
      {children}
    </div>
  );
}

function DeadlineBadge({ submittedAt }) {
  if (!submittedAt) return null;
  const deadline = new Date(new Date(submittedAt).getTime() + 24 * 3600 * 1000);
  return (
    <span className="text-xs text-amber-700 bg-amber-100 px-2 py-1 rounded">
      Modificabile fino a: {deadline.toLocaleString()}
    </span>
  );
}

export default function App() {
  const [{ url, key }, setCfg] = useState(loadConfig());
  const sb = useMemo(() => makeSB(url, key), [url, key]);

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('Cantiere');
  const [user, setUser] = useState(null);
  const [appUser, setAppUser] = useState(null);

  const [step, setStep] = useState(0);

  const [siteName, setSiteName] = useState('');
  const [jobCode, setJobCode] = useState('');
  const [requesterName, setRequesterName] = useState('');
  const [pickupDate, setPickupDate] = useState('');

  const [items, setItems] = useState([]);
  const [category, setCategory] = useState('Tutti');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState({});

  const [orderId, setOrderId] = useState(null);
  const [status, setStatus] = useState('RAM');
  const [submittedAt, setSubmittedAt] = useState(null);

  const canEdit = useMemo(() => {
    if (!submittedAt) return true;
    const now = Date.now();
    const deadline = new Date(submittedAt).getTime() + 24 * 3600 * 1000;
    return (
      now < deadline && ['INVIATA', 'IN_VALUTAZIONE', 'BOZZA'].includes(status)
    );
  }, [submittedAt, status]);

  useEffect(() => {
    (async () => {
      if (!sb) return;
      const {
        data: { user: u },
      } = await sb.auth.getUser();
      if (u) {
        setUser(u);
        await ensureAppUser();
      }
      await loadCatalog();
    })();
  }, [sb]);

  async function loadCatalog() {
    if (!sb) {
      setItems([
        {
          id: 'm1',
          sku: 'FG16-3G1.5',
          name: 'Cavo FG16 3G1.5',
          uom: 'm',
          type: 'Cavi',
        },
        {
          id: 'm2',
          sku: 'CAN-60x40',
          name: 'Canalina 60x40',
          uom: 'm',
          type: 'Canaline',
        },
        {
          id: 'p1',
          sku: 'PRS-M20',
          name: 'Pressacavo M20',
          uom: 'pz',
          type: 'Pressacavi',
        },
        {
          id: 'm3',
          sku: 'FG16-5G2.5',
          name: 'Cavo FG16 5G2.5',
          uom: 'm',
          type: 'Cavi',
        },
        {
          id: 'pz1',
          sku: 'MRS-6mm',
          name: 'Morsetto 6mm',
          uom: 'pz',
          type: 'Morsetteria',
        },
      ]);
      return;
    }
    const { data } = await sb
      .from('item')
      .select('*')
      .eq('is_active', true)
      .limit(500);
    setItems(data || []);
  }

  async function signIn() {
    if (!sb) {
      alert('Inserisci URL e KEY Supabase in Impostazioni.');
      return;
    }
    if (!email) {
      alert('Inserisci la tua email.');
      return;
    }
    const redirectTo = window.location.href;
    const { error } = await sb.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo },
    });
    if (error) {
      alert(error.message);
      return;
    }
    alert('Controlla la mail: clicca il link per entrare, poi torna qui.');
  }

  async function refreshUser() {
    if (!sb) return;
    const {
      data: { user: u },
    } = await sb.auth.getUser();
    setUser(u || null);
    if (u) await ensureAppUser();
  }

  async function ensureAppUser() {
    const { data, error } = await sb.rpc('ensure_app_user', {
      p_full_name: fullName,
      p_role: 'CANTIERE',
    });
    if (!error) setAppUser(data);
  }

  function persistConfig() {
    saveConfig(url, key);
    alert('Impostazioni salvate.');
  }

  const categories = useMemo(
    () => ['Tutti', ...Array.from(new Set(items.map((i) => i.type)))],
    [items]
  );

  function addToCart(it, delta) {
    setCart((prev) => {
      const cur = prev[it.id]?.qty || 0;
      let next = cur + delta;
      if (!UOM_DECIMAL.has(it.uom)) next = Math.round(next);
      if (next < 0) next = 0;
      const copy = { ...prev };
      if (next === 0) delete copy[it.id];
      else copy[it.id] = { item: it, qty: next };
      return copy;
    });
  }
  function setQty(it, v) {
    let n = Number(v);
    if (Number.isNaN(n) || n < 0) n = 0;
    if (!UOM_DECIMAL.has(it.uom)) n = Math.round(n);
    setCart((p) => {
      const c = { ...p };
      if (n === 0) delete c[it.id];
      else c[it.id] = { item: it, qty: n };
      return c;
    });
  }

  async function saveDraft() {
    if (!siteName || !jobCode || !requesterName || !pickupDate) {
      alert('Compila tutti i campi prima di continuare.');
      return;
    }
    if (!sb || !appUser) {
      setStep(1);
      return;
    }

    if (!orderId) {
      const { data, error } = await sb
        .from('order_request')
        .insert({
          owner_user_id: appUser.id,
          site_name: siteName,
          job_code: jobCode,
          requester_name: requesterName,
          pickup_date: pickupDate,
          status: 'BOZZA',
        })
        .select('*')
        .single();
      if (error) {
        alert(error.message);
        return;
      }
      setOrderId(data.id);
      setStatus(data.status);
      setSubmittedAt(data.submitted_at);
    } else {
      const { error } = await sb
        .from('order_request')
        .update({
          site_name: siteName,
          job_code: jobCode,
          requester_name: requesterName,
          pickup_date: pickupDate,
        })
        .eq('id', orderId);
      if (error) {
        alert(error.message);
        return;
      }
    }
    setStep(1);
  }

  async function submitOrder() {
    if (Object.keys(cart).length === 0) {
      alert('Aggiungi almeno una riga.');
      return;
    }
    for (const k of Object.keys(cart)) {
      const { item, qty } = cart[k];
      const payload = {
        order_id: orderId,
        item_id: item.id,
        sku: item.sku,
        name: item.name,
        qty,
        uom: item.uom,
      };
      await sb.from('order_line').insert(payload);
    }
    const { data, error } = await sb.rpc('submit_order', {
      p_order_id: orderId,
    });
    if (error) {
      alert(error.message);
      return;
    }
    setStatus(data.status);
    setSubmittedAt(data.submitted_at);
    setStep(2);
  }

  async function patchHeader() {
    if (!canEdit) {
      alert('Non più modificabile (>24h)');
      return;
    }
    await saveDraft();
  }

  const filtered = items.filter(
    (i) =>
      (category === 'Tutti' || i.type === category) &&
      (!search ||
        (i.name + ' ' + i.sku).toLowerCase().includes(search.toLowerCase()))
  );
  const cartCount = Object.values(cart).reduce(
    (s, r) => s + (r.qty > 0 ? 1 : 0),
    0
  );

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white border-b">
        <div className="max-w-5xl mx-auto p-4 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Ordini Cantieri</h1>
          <div className="flex items-center gap-2">
            <details className="text-sm">
              <summary className="cursor-pointer">Impostazioni</summary>
              <div className="bg-white p-3 border rounded-xl mt-2 w-[320px]">
                <Input
                  label="Supabase URL"
                  value={url}
                  onChange={(e) => setCfg({ url: e.target.value, key })}
                  placeholder="https://xxxx.supabase.co"
                />
                <Input
                  label="Supabase ANON KEY"
                  value={key}
                  onChange={(e) => setCfg({ url, key: e.target.value })}
                  placeholder="eyJhbGciOi..."
                />
                <Input
                  label="Il tuo nome (profilo)"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setCfg({ url: '', key: '' });
                      saveConfig('', '');
                    }}
                  >
                    Reset
                  </Button>
                  <Button onClick={persistConfig}>Salva</Button>
                </div>
              </div>
            </details>
            <div className="text-sm text-gray-500">
              {status}
              {submittedAt && (
                <span>
                  {' '}
                  · <DeadlineBadge submittedAt={submittedAt} />
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      {!user && (
        <Section title="Accedi">
          <p className="text-sm text-gray-600 mb-3">
            Inserisci la tua email per ricevere il link di accesso.
          </p>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tuo@email.it"
            />
            <div className="flex items-end">
              <Button onClick={signIn}>Invia link</Button>
            </div>
          </div>
          <div className="mt-3 text-xs text-gray-500">
            Dopo aver cliccato il link nella mail, torna qui e premi
            <Button variant="ghost" onClick={refreshUser}>
              Aggiorna
            </Button>
            .
          </div>
        </Section>
      )}

      {user && appUser && (
        <>
          {step === 0 && (
            <Section
              title="Testata ordine"
              actions={
                <Button onClick={saveDraft}>Prosegui al catalogo</Button>
              }
            >
              <div className="grid sm:grid-cols-2 gap-4">
                <Input
                  label="Nome cantiere"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  placeholder="Es. Molino Rossi"
                />
                <Input
                  label="Commessa"
                  value={jobCode}
                  onChange={(e) => setJobCode(e.target.value)}
                  placeholder="Es. MR-2025-14"
                />
                <Input
                  label="Tuo nome"
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  placeholder="Es. Gianvito"
                />
                <Input
                  label="Data ritiro"
                  type="date"
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                />
              </div>
              <p className="text-xs text-gray-500 mt-2">
                I campi sono modificabili entro 24 ore dall'invio.
              </p>
            </Section>
          )}

          {step === 1 && (
            <>
              <Section title="Catalogo">
                <div className="flex flex-wrap gap-2 mb-3">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setCategory(cat)}
                      className={cx(
                        'px-3 py-1 rounded-full border text-sm',
                        category === cat
                          ? 'bg-black text-white border-black'
                          : 'bg-white border-gray-300'
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="mb-4">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cerca nome/SKU…"
                    className="w-full border rounded-lg p-2"
                  />
                </div>
                <div className="grid gap-3">
                  {filtered.map((it) => {
                    const cur = cart[it.id]?.qty || 0;
                    return (
                      <div
                        key={it.id}
                        className="flex items-center justify-between border rounded-xl bg-white p-3"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-14 h-14 bg-gray-100 rounded-lg" />
                          <div>
                            <div className="font-medium">{it.name}</div>
                            <div className="text-xs text-gray-500">
                              {it.sku} · U.M. {it.uom}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            onClick={() => addToCart(it, -1)}
                          >
                            −
                          </Button>
                          <input
                            value={cur}
                            onChange={(e) => setQty(it, e.target.value)}
                            className="w-24 border rounded-lg p-2 text-center"
                            inputMode="decimal"
                          />
                          <Button
                            variant="ghost"
                            onClick={() => addToCart(it, +1)}
                          >
                            +
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Section>
              <div className="max-w-3xl mx-auto p-4 flex justify-between">
                <Button variant="ghost" onClick={() => setStep(0)}>
                  Indietro
                </Button>
                <Button onClick={() => setStep(2)}>
                  Vai al riepilogo ({cartCount})
                </Button>
              </div>
            </>
          )}

          {step === 2 && (
            <Section
              title="Riepilogo"
              actions={
                <>
                  <Button variant="ghost" onClick={() => setStep(1)}>
                    Modifica righe
                  </Button>
                  {canEdit && (
                    <Button onClick={patchHeader}>Aggiorna testata</Button>
                  )}
                  <Button onClick={submitOrder}>Invia ordine</Button>
                </>
              }
            >
              <div className="grid sm:grid-cols-2 gap-4 mb-4">
                <Input
                  label="Nome cantiere"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  disabled={!canEdit}
                />
                <Input
                  label="Commessa"
                  value={jobCode}
                  onChange={(e) => setJobCode(e.target.value)}
                  disabled={!canEdit}
                />
                <Input
                  label="Tuo nome"
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  disabled={!canEdit}
                />
                <Input
                  label="Data ritiro"
                  type="date"
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
              <div className="border rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="text-left p-2">SKU</th>
                      <th className="text-left p-2">Descrizione</th>
                      <th className="text-right p-2">U.M.</th>
                      <th className="text-right p-2">Qty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.values(cart).map(({ item, qty }) => (
                      <tr key={item.id} className="border-t">
                        <td className="p-2">{item.sku}</td>
                        <td className="p-2">{item.name}</td>
                        <td className="p-2 text-right">{item.uom}</td>
                        <td className="p-2 text-right">{qty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-gray-500 mt-2">
                Dopo l'invio, potrai modificare entro 24 ore se lo stato è
                INVIATA/IN_VALUTAZIONE.
              </p>
            </Section>
          )}
        </>
      )}

      <footer className="text-center text-xs text-gray-400 py-6">
        MVP Ordini Cantieri · ©
      </footer>
    </div>
  );
}
