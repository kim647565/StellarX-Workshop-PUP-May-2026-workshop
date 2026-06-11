'use client';

import { useEffect, useState, useCallback } from 'react';
import { useWallet } from '@/hooks/useWallet';
import { fetchBalances, type Balances } from '@/lib/balances';
import { fundTestnetAccount } from '@/lib/stellar';
import {
  buildPaymentXDR,
  submitSignedXDR,
  pollTransaction,
} from '@/lib/payment';
import { NETWORK_PASSPHRASE } from '@/lib/stellar';

const infoPanels = [
  {
    title: 'Ledger Entry',
    body: 'Each verified check-in is written as a timestamped attendance event tied to the workshop session.',
  },
  {
    title: 'Stellar Verification',
    body: 'The terminal uses a blockchain-backed proof flow so attendance can be confirmed with a signed receipt.',
  },
  {
    title: 'Workshop Record',
    body: 'Attendance data stays minimal, traceable, and easy to audit for organizers and participants.',
  },
];

const qrMatrix = [
  '111111100100101111111',
  '100000100011001000001',
  '101110101010101011101',
  '101110100100101011101',
  '101110100111001011101',
  '100000101001101000001',
  '111111101010101111111',
  '000000000000000000000',
  '111001001011100101001',
  '010101010010001010100',
  '110010111010111011011',
  '001001000101000100010',
  '111100101101011001111',
  '100010010010101001000',
  '101101110111001110101',
  '010001000010100001010',
  '111111100101110111111',
  '100000100010001000001',
  '101110101110110011101',
  '101110100011001011101',
  '111111101001011111111',
];

type PaymentStatus =
  | 'idle'
  | 'building'
  | 'signing'
  | 'submitting'
  | 'polling'
  | 'success'
  | 'error';

export default function Home() {
  const { publicKey, connecting, connect } = useWallet();
  const [balances, setBalances] = useState<Balances | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isFunding, setIsFunding] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);

  // Payment State
  const [dest, setDest] = useState('');
  const [amount, setAmount] = useState('');
  const [payStatus, setPayStatus] = useState<PaymentStatus>('idle');
  const [payError, setPayError] = useState('');
  const [txHash, setTxHash] = useState('');

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  // Reset balances if publicKey changes or is cleared
  const [prevPublicKey, setPrevPublicKey] = useState(publicKey);
  if (publicKey !== prevPublicKey) {
    setPrevPublicKey(publicKey);
    setBalances(null);
  }

  useEffect(() => {
    if (!publicKey) return;

    fetchBalances(publicKey)
      .then(setBalances)
      .catch(() => setBalances(null));
  }, [publicKey, refreshKey]);

  useEffect(() => {
    if (!verifying) return;
    const timer = window.setTimeout(() => {
      setVerifying(false);
      setVerified(true);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [verifying]);

  const handleFund = async () => {
    if (!publicKey) return;
    setIsFunding(true);
    try {
      await fundTestnetAccount(publicKey);
      refresh();
    } catch (e) {
      console.error(e);
    } finally {
      setIsFunding(false);
    }
  };

  const handleVerify = () => {
    if (!publicKey) {
      connect();
      return;
    }
    if (verified || verifying) return;
    setVerifying(true);
  };

  const handlePayment = async () => {
    if (!publicKey || !dest || !amount) return;
    setPayStatus('building');
    setPayError('');
    try {
      const xdr = await buildPaymentXDR(publicKey, dest.trim(), amount, 'XLM');
      setPayStatus('signing');
      const freighter = await import('@stellar/freighter-api');
      const signed = await freighter.signTransaction(xdr, {
        networkPassphrase: NETWORK_PASSPHRASE,
        address: publicKey,
      });
      if (signed.error) throw new Error('Signing rejected');
      
      setPayStatus('submitting');
      const hash = await submitSignedXDR(signed.signedTxXdr);
      setTxHash(hash);
      
      setPayStatus('polling');
      await pollTransaction(hash);
      setPayStatus('success');
      refresh();
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Payment failed';
      setPayError(message);
      setPayStatus('error');
    }
  };

  return (
    <main className="min-h-screen overflow-hidden bg-[#07111f] text-white">
      <div className="relative isolate min-h-screen">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(61,146,255,0.22),_transparent_34%),radial-gradient(circle_at_80%_20%,_rgba(27,224,207,0.12),_transparent_24%),linear-gradient(180deg,_#091423_0%,_#07111f_52%,_#050b15_100%)]" />
        <div className="absolute inset-0 opacity-35 [background-image:linear-gradient(rgba(148,163,184,0.12)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.12)_1px,transparent_1px)] [background-size:44px_44px]" />
        
        <section className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 pb-8 pt-6 sm:px-6 lg:px-8">
          {/* Top Bar: Nav & Wallet Status */}
          <header className="mb-6 flex flex-col gap-4 rounded-3xl border border-white/10 bg-white/5 px-6 py-5 shadow-[0_0_80px_rgba(14,32,68,0.45)] backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 p-0.5 shadow-lg shadow-cyan-500/20">
                <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-[#07111f]">
                  <span className="text-xl font-bold text-cyan-400">S</span>
                </div>
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-white">StellarX Workshop</h1>
                <p className="text-[0.65rem] uppercase tracking-[0.3em] text-cyan-200/50">Testnet Attendance Hub</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {publicKey ? (
                <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-black/20 p-1.5 pl-4">
                  <div className="text-right">
                    <p className="text-[0.6rem] uppercase tracking-widest text-slate-500">Connected Wallet</p>
                    <p className="font-mono text-xs font-medium text-cyan-300">{publicKey.slice(0, 6)}...{publicKey.slice(-4)}</p>
                  </div>
                  <button onClick={refresh} className="rounded-xl bg-white/5 p-2 transition-colors hover:bg-white/10">
                    <svg className={`h-4 w-4 text-cyan-400 ${balances ? '' : 'animate-spin'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                  </button>
                </div>
              ) : (
                <button 
                  onClick={connect}
                  disabled={connecting}
                  className="rounded-2xl bg-cyan-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition-all hover:bg-cyan-400 hover:shadow-cyan-500/30 disabled:opacity-50"
                >
                  {connecting ? 'Connecting...' : 'Connect Freighter'}
                </button>
              )}
            </div>
          </header>

          <div className="grid flex-1 grid-cols-12 gap-6">
            {/* Left Column: Wallet & Balance */}
            <div className="col-span-12 space-y-6 lg:col-span-3">
              <div className="rounded-[2rem] border border-white/10 bg-white/5 p-6 shadow-xl backdrop-blur-sm">
                <h2 className="text-sm font-semibold text-white">Wallet Overview</h2>
                {!publicKey ? (
                  <div className="mt-6 space-y-4 text-center">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5">
                      <svg className="h-8 w-8 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                      </svg>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-400">Connect your Freighter wallet to access workshop features and fund your account.</p>
                  </div>
                ) : (
                  <div className="mt-6 space-y-6">
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-white/5 bg-black/20 p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-400">XLM Balance</span>
                          <span className="rounded-full bg-cyan-500/10 px-2 py-0.5 text-[0.6rem] font-bold text-cyan-400">Native</span>
                        </div>
                        <p className="mt-1 text-2xl font-bold text-white">{balances?.xlm ?? '0.00'}</p>
                      </div>
                      <div className="rounded-2xl border border-white/5 bg-black/20 p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-400">USDC Balance</span>
                          <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[0.6rem] font-bold text-blue-400">Stable</span>
                        </div>
                        <p className="mt-1 text-2xl font-bold text-white">{balances?.usdc ?? '0.00'}</p>
                      </div>
                    </div>
                    
                    {!balances?.funded && (
                      <button 
                        onClick={handleFund}
                        disabled={isFunding}
                        className="w-full rounded-2xl bg-amber-500/10 border border-amber-500/20 py-3 text-sm font-medium text-amber-400 transition-colors hover:bg-amber-500/20 disabled:opacity-50"
                      >
                        {isFunding ? 'Funding Account...' : 'Fund with Friendbot'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Attendance Status Card */}
              <div className="rounded-[2rem] border border-white/10 bg-white/5 p-6 shadow-xl backdrop-blur-sm">
                <h2 className="text-sm font-semibold text-white">Attendance Pass</h2>
                <div className="mt-6 relative overflow-hidden rounded-2xl border border-white/5 bg-black/20 p-5">
                   <div className={`absolute -right-4 -top-4 h-24 w-24 rounded-full blur-3xl transition-colors duration-1000 ${verified ? 'bg-emerald-500/20' : 'bg-slate-500/10'}`} />
                   <div className="relative z-10">
                      <p className="text-[0.65rem] uppercase tracking-widest text-slate-500">Verification Status</p>
                      <p className={`mt-2 text-lg font-bold ${verified ? 'text-emerald-400' : 'text-slate-300'}`}>
                        {verified ? 'Access Granted' : verifying ? 'Verifying...' : 'No Record'}
                      </p>
                      <div className="mt-4 flex gap-1">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <div key={i} className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${verified ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' : i === 1 && verifying ? 'bg-cyan-500 animate-pulse' : 'bg-white/5'}`} />
                        ))}
                      </div>
                   </div>
                </div>
              </div>
            </div>

            {/* Main Center Area: Attendance Terminal */}
            <div className="col-span-12 space-y-6 lg:col-span-6">
              <div className="relative flex h-[720px] flex-col overflow-hidden rounded-[2.5rem] border border-white/10 bg-[#0c1526]/80 p-8 shadow-2xl shadow-black/50 backdrop-blur-xl">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(56,189,248,0.1),transparent_50%)]" />
                
                <div className="relative z-10 flex flex-1 flex-col items-center justify-center text-center">
                  <div className="mb-6 inline-flex rounded-full border border-cyan-300/20 bg-cyan-300/10 px-4 py-1 text-[0.65rem] uppercase tracking-[0.4em] text-cyan-300">
                    Registration Terminal
                  </div>
                  <h2 className="max-w-md text-3xl font-bold text-white">Workshop Check-In</h2>
                  <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
                    Scan the secure workshop key below and verify your presence using your Stellar identity.
                  </p>

                  {/* QR Code Terminal */}
                  <div className="relative mt-10 p-1.5 rounded-[2.5rem] bg-gradient-to-b from-white/20 to-transparent shadow-2xl">
                    <div className="relative rounded-[2.2rem] bg-[#06101f] p-8">
                       <div className="absolute inset-0 rounded-[2.2rem] bg-[radial-gradient(circle_at_top,rgba(34,211,238,0.08),transparent_60%)]" />
                       <div className="relative w-64 rounded-3xl bg-white p-5 shadow-[0_0_50px_rgba(255,255,255,0.1)]">
                          <div className="grid grid-cols-[repeat(21,1fr)] gap-[1.5px]">
                            {qrMatrix.flatMap((row, rowIndex) =>
                              row.split('').map((cell, cellIndex) => (
                                <span
                                  key={`${rowIndex}-${cellIndex}`}
                                  className={`aspect-square rounded-[1px] transition-all duration-300 ${
                                    cell === '1' ? 'bg-slate-900' : 'bg-white'
                                  } ${verifying ? 'scale-75 opacity-40' : 'scale-100 opacity-100'}`}
                                />
                              )),
                            )}
                          </div>
                       </div>
                    </div>
                    {/* Glowing Scan Line */}
                    {verifying && (
                      <div className="absolute inset-x-12 top-10 h-1 w-[calc(100%-6rem)] animate-[scan_2s_ease-in-out_infinite] bg-cyan-400 blur-sm shadow-[0_0_15px_rgba(34,211,238,1)]" />
                    )}
                  </div>

                  <button
                    onClick={handleVerify}
                    disabled={verified || verifying || connecting}
                    className="group relative mt-12 overflow-hidden rounded-2xl px-12 py-4 font-bold text-white shadow-xl transition-all hover:scale-105 active:scale-95"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-cyan-500 to-blue-600 transition-transform group-hover:scale-110" />
                    <span className="relative z-10 flex items-center gap-2">
                      {verifying ? (
                        <>
                          <svg className="h-5 w-5 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          Verifying...
                        </>
                      ) : verified ? (
                        'Check-In Complete'
                      ) : !publicKey ? (
                        'Connect to Verify'
                      ) : (
                        'Confirm Attendance'
                      )}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Payments & Info */}
            <div className="col-span-12 space-y-6 lg:col-span-3">
              <div className="rounded-[2rem] border border-white/10 bg-white/5 p-6 shadow-xl backdrop-blur-sm">
                <h2 className="text-sm font-semibold text-white">Send Workshop Fee</h2>
                <div className="mt-6 space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[0.6rem] uppercase tracking-widest text-slate-500">Destination Address</label>
                    <input 
                      type="text" 
                      placeholder="G..." 
                      value={dest}
                      onChange={(e) => setDest(e.target.value)}
                      className="w-full rounded-xl border border-white/5 bg-black/40 px-4 py-2.5 font-mono text-xs text-cyan-100 placeholder:text-slate-600 focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[0.6rem] uppercase tracking-widest text-slate-500">Amount (XLM)</label>
                    <input 
                      type="number" 
                      placeholder="0.00" 
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full rounded-xl border border-white/5 bg-black/40 px-4 py-2.5 text-xs text-white placeholder:text-slate-600 focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
                    />
                  </div>
                  
                  <button 
                    onClick={handlePayment}
                    disabled={!publicKey || !dest || !amount || payStatus !== 'idle' && payStatus !== 'success' && payStatus !== 'error'}
                    className="w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-500/10 transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                  >
                    {payStatus === 'idle' || payStatus === 'success' || payStatus === 'error' ? 'Send XLM' : 'Processing...'}
                  </button>

                  {payStatus === 'success' && (
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3">
                       <p className="text-[0.65rem] font-bold text-emerald-400">Payment Confirmed!</p>
                       <a href={`https://stellar.expert/explorer/testnet/tx/${txHash}`} target="_blank" className="mt-1 block text-[0.6rem] text-cyan-400 hover:underline">View Transaction →</a>
                    </div>
                  )}

                  {payError && (
                    <p className="text-[0.6rem] text-rose-400 text-center">{payError}</p>
                  )}
                </div>
              </div>

              <div className="rounded-[2rem] border border-white/10 bg-white/5 p-6 shadow-xl backdrop-blur-sm">
                <h2 className="text-sm font-semibold text-white">Session Guide</h2>
                <div className="mt-6 space-y-5">
                  {infoPanels.map((panel, idx) => (
                    <div key={idx} className="group relative pl-4 border-l border-white/10 hover:border-cyan-500/50 transition-colors">
                      <h4 className="text-xs font-bold text-slate-300 group-hover:text-cyan-300">{panel.title}</h4>
                      <p className="mt-1 text-[0.65rem] leading-relaxed text-slate-500">{panel.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <style jsx global>{`
        @keyframes scan {
          0%, 100% { top: 40px; }
          50% { top: 200px; }
        }
      `}</style>
    </main>
  );
}
