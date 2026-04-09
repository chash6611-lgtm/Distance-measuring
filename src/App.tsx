/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { 
  MapPin, 
  Navigation, 
  Mountain, 
  Flag, 
  RotateCcw, 
  Play, 
  Square, 
  Activity,
  Info,
  ChevronRight,
  LocateFixed,
  History,
  Trash2,
  Calendar
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// --- Types ---

type Mode = 'golf' | 'hiking' | 'straight';

interface Point {
  lat: number;
  lng: number;
  timestamp: number;
}

interface HistoryRecord {
  id: string;
  mode: Mode;
  distance: number;
  calories: number;
  timestamp: number;
}

// --- Utils ---

/**
 * Calculates distance between two coordinates in meters using Haversine formula.
 */
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) *
    Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * Estimates calories burned based on distance and activity type.
 */
function estimateCalories(distanceMeters: number, mode: Mode): number {
  const rate = mode === 'hiking' ? 0.08 : 0.05;
  return distanceMeters * rate;
}

// --- Components ---

export default function App() {
  const [mode, setMode] = useState<Mode>('golf');
  const [isTracking, setIsTracking] = useState(false);
  const [currentPos, setCurrentPos] = useState<Point | null>(null);
  const [startPos, setStartPos] = useState<Point | null>(null);
  const [path, setPath] = useState<Point[]>([]);
  const [totalDistance, setTotalDistance] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryRecord[]>(() => {
    const saved = localStorage.getItem('psh_distance_history');
    return saved ? JSON.parse(saved) : [];
  });
  const [view, setView] = useState<'tracker' | 'history'>('tracker');
  
  const watchIdRef = useRef<number | null>(null);

  // --- Logic ---

  useEffect(() => {
    localStorage.setItem('psh_distance_history', JSON.stringify(history));
  }, [history]);

  const stopTracking = useCallback((save: boolean = true) => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    
    // Save to history if requested and distance is significant
    if (save && totalDistance > 1) {
      const newRecord: HistoryRecord = {
        id: crypto.randomUUID(),
        mode,
        distance: totalDistance,
        calories: estimateCalories(totalDistance, mode),
        timestamp: Date.now(),
      };
      setHistory(prev => [newRecord, ...prev]);
    }
    
    setIsTracking(false);
  }, [totalDistance, mode]);

  const startTracking = useCallback(() => {
    if (!navigator.geolocation) {
      setError('이 브라우저에서는 위치 정보를 지원하지 않습니다.');
      return;
    }

    setError(null);
    setIsTracking(true);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point: Point = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          timestamp: pos.timestamp,
        };
        setStartPos(point);
        setCurrentPos(point);
        setPath([point]);
        setTotalDistance(0);
      },
      (err) => {
        setError(`위치 정보를 가져올 수 없습니다: ${err.message}`);
        setIsTracking(false);
      },
      { enableHighAccuracy: true }
    );

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const newPoint: Point = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          timestamp: pos.timestamp,
        };

        setCurrentPos(newPoint);

        if (mode === 'hiking') {
          setPath((prev) => {
            const lastPoint = prev[prev.length - 1];
            if (lastPoint) {
              const dist = calculateDistance(lastPoint.lat, lastPoint.lng, newPoint.lat, newPoint.lng);
              if (dist > 2) {
                setTotalDistance((d) => d + dist);
                return [...prev, newPoint];
              }
            }
            return prev;
          });
        } else {
          setStartPos((start) => {
            if (start) {
              const dist = calculateDistance(start.lat, start.lng, newPoint.lat, newPoint.lng);
              setTotalDistance(dist);
            }
            return start;
          });
        }
      },
      (err) => {
        setError(`추적 중 오류 발생: ${err.message}`);
      },
      { enableHighAccuracy: true }
    );
  }, [mode]);

  const reset = () => {
    stopTracking(false);
    setStartPos(null);
    setCurrentPos(null);
    setPath([]);
    setTotalDistance(0);
    setError(null);
  };

  const clearHistory = () => {
    if (confirm('모든 기록을 삭제하시겠습니까?')) {
      setHistory([]);
    }
  };

  const deleteRecord = (id: string) => {
    setHistory(prev => prev.filter(r => r.id !== id));
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  // --- UI Helpers ---

  const formatDistance = (meters: number) => {
    if (meters < 1000) return `${meters.toFixed(1)}m`;
    return `${(meters / 1000).toFixed(2)}km`;
  };

  const calories = estimateCalories(totalDistance, mode);

  const totalHistoryDistance = history.reduce((acc, r) => acc + r.distance, 0);
  const totalHistoryCalories = history.reduce((acc, r) => acc + r.calories, 0);

  return (
    <div className={`min-h-screen transition-colors duration-700 text-[#1E293B] font-sans selection:bg-blue-100 ${
      mode === 'golf' ? 'bg-green-50' :
      mode === 'hiking' ? 'bg-orange-50' :
      'bg-[#F8FAFC]'
    }`}>
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-slate-200 px-6 py-4 sticky top-0 z-20 shadow-sm">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-lg transition-colors duration-500 ${
              mode === 'golf' ? 'bg-green-600 shadow-green-200' :
              mode === 'hiking' ? 'bg-orange-600 shadow-orange-200' :
              'bg-blue-600 shadow-blue-200'
            }`}>
              <Navigation className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">푸른별빛하늘</h1>
              <p className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">이동거리측정기</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button 
              onClick={() => setView(view === 'tracker' ? 'history' : 'tracker')}
              className={`p-2 rounded-full transition-colors ${view === 'history' ? 'bg-blue-50 text-blue-600' : 'text-slate-500 hover:bg-slate-100'}`}
              title="기록 보기"
            >
              <History className="w-5 h-5" />
            </button>
            <button 
              onClick={reset}
              className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-500"
              title="초기화"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto p-6 space-y-6 relative z-10">
        <AnimatePresence mode="wait">
          {view === 'tracker' ? (
            <motion.div 
              key="tracker"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-6"
            >
              {/* Mode Selector */}
              <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm flex gap-1">
                {(['golf', 'hiking', 'straight'] as Mode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      if (!isTracking) setMode(m);
                    }}
                    disabled={isTracking}
                    className={`flex-1 py-3 rounded-xl flex flex-col items-center justify-center gap-1.5 transition-all duration-300 ${
                      mode === m 
                        ? (m === 'golf' ? 'bg-green-600 text-white shadow-lg shadow-green-100' : 
                           m === 'hiking' ? 'bg-orange-600 text-white shadow-lg shadow-orange-100' : 
                           'bg-blue-600 text-white shadow-lg shadow-blue-100')
                        : 'text-slate-500 hover:bg-slate-50'
                    } ${isTracking ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    {m === 'golf' && <Flag className="w-5 h-5" />}
                    {m === 'hiking' && <Mountain className="w-5 h-5" />}
                    {m === 'straight' && <LocateFixed className="w-5 h-5" />}
                    <span className="text-xs font-bold">
                      {m === 'golf' ? '골프 비거리' : m === 'hiking' ? '등산 추적' : '직선 거리'}
                    </span>
                  </button>
                ))}
              </div>

              {/* Main Display */}
              <motion.div 
                layout
                className={`rounded-[2.5rem] p-8 border shadow-2xl relative overflow-hidden min-h-[340px] flex flex-col justify-center transition-all duration-700 ${
                  mode === 'golf' ? 'border-green-800 shadow-green-900/20' :
                  mode === 'hiking' ? 'border-orange-800 shadow-orange-900/20' :
                  'bg-white border-slate-200 shadow-slate-200/50'
                }`}
              >
                {/* Dynamic Background Image */}
                <AnimatePresence mode="wait">
                  {mode === 'golf' && (
                    <motion.div
                      key="golf-bg"
                      initial={{ opacity: 0, scale: 1.1 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.1 }}
                      transition={{ duration: 0.8 }}
                      className="absolute inset-0 z-0"
                    >
                      <img 
                        src="https://images.unsplash.com/photo-1587174486073-ae5e5cff23aa?auto=format&fit=crop&q=80&w=800" 
                        alt="Golf Course" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-black/40" />
                    </motion.div>
                  )}
                  {mode === 'hiking' && (
                    <motion.div
                      key="hiking-bg"
                      initial={{ opacity: 0, scale: 1.1 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.1 }}
                      transition={{ duration: 0.8 }}
                      className="absolute inset-0 z-0"
                    >
                      <img 
                        src="https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&q=80&w=800" 
                        alt="Mountain" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-black/40" />
                    </motion.div>
                  )}
                  {mode === 'straight' && (
                    <motion.div
                      key="straight-bg"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 z-0 bg-gradient-to-br from-blue-500 to-blue-700"
                    >
                      <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.8),transparent)]" />
                    </motion.div>
                  )}
                </AnimatePresence>
                
                <div className="relative z-10 flex flex-col items-center text-center space-y-2">
                  <span className={`text-[10px] font-black uppercase tracking-[0.2em] px-4 py-1 rounded-full backdrop-blur-md border shadow-sm ${
                    mode === 'straight' || mode === 'golf' || mode === 'hiking'
                      ? 'text-white bg-white/20 border-white/30'
                      : 'text-slate-500 bg-white/80 border-slate-200'
                  }`}>
                    {mode === 'golf' ? '골프 비거리 측정 중' : mode === 'hiking' ? '등산 경로 추적 중' : '직선 거리 측정 중'}
                  </span>
                  
                  <motion.div 
                    key={totalDistance}
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className={`text-8xl font-black tracking-tighter flex items-baseline gap-1 drop-shadow-lg ${
                      mode === 'straight' || mode === 'golf' || mode === 'hiking' ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {totalDistance < 1000 ? totalDistance.toFixed(1) : (totalDistance / 1000).toFixed(2)}
                    <span className={`text-2xl font-bold ml-1 ${
                      mode === 'straight' || mode === 'golf' || mode === 'hiking' ? 'text-white/70' : 'text-blue-600'
                    }`}>
                      {totalDistance < 1000 ? 'm' : 'km'}
                    </span>
                  </motion.div>

                  {/* Daily Total Display on Main Screen */}
                  {history.length > 0 && (
                    <motion.div 
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`mt-4 px-5 py-2 backdrop-blur-xl rounded-2xl border flex items-center gap-3 shadow-lg ${
                        mode === 'straight' || mode === 'golf' || mode === 'hiking'
                          ? 'bg-black/30 border-white/20 text-white'
                          : 'bg-blue-50/80 border-blue-100 text-blue-600'
                      }`}
                    >
                      <div className="flex flex-col items-start">
                        <span className="text-[9px] font-black uppercase tracking-widest opacity-60">오늘 누적 합계</span>
                        <span className="text-base font-black">{formatDistance(totalHistoryDistance + (isTracking ? totalDistance : 0))}</span>
                      </div>
                      <div className="w-px h-6 bg-white/20" />
                      <div className="flex flex-col items-start">
                        <span className="text-[9px] font-black uppercase tracking-widest opacity-60">총 칼로리</span>
                        <span className="text-base font-black">{(totalHistoryCalories + (isTracking ? calories : 0)).toFixed(0)} <span className="text-[10px]">kcal</span></span>
                      </div>
                    </motion.div>
                  )}
                </div>

                <div className="mt-10 grid grid-cols-2 gap-4 relative z-10">
                  <div className={`backdrop-blur-xl p-4 rounded-3xl border shadow-sm transition-colors duration-500 ${
                    mode === 'straight' || mode === 'golf' || mode === 'hiking'
                      ? 'bg-white/10 border-white/20 text-white'
                      : 'bg-white/70 border-white/50 text-slate-800'
                  }`}>
                    <div className="flex items-center gap-2 opacity-60 mb-1">
                      <Activity className="w-4 h-4" />
                      <span className="text-[10px] font-bold uppercase tracking-wider">소모 칼로리</span>
                    </div>
                    <div className="text-xl font-black">
                      {calories.toFixed(1)} <span className="text-xs opacity-60">kcal</span>
                    </div>
                  </div>
                  <div className={`backdrop-blur-xl p-4 rounded-3xl border shadow-sm transition-colors duration-500 ${
                    mode === 'straight' || mode === 'golf' || mode === 'hiking'
                      ? 'bg-white/10 border-white/20 text-white'
                      : 'bg-white/70 border-white/50 text-slate-800'
                  }`}>
                    <div className="flex items-center gap-2 opacity-60 mb-1">
                      <MapPin className="w-4 h-4" />
                      <span className="text-[10px] font-bold uppercase tracking-wider">상태</span>
                    </div>
                    <div className={`text-sm font-black flex items-center gap-1.5 ${isTracking ? 'text-green-400' : 'opacity-60'}`}>
                      <div className={`w-2 h-2 rounded-full ${isTracking ? 'bg-green-400 animate-pulse' : 'bg-white/30'}`} />
                      {isTracking ? '추적 중' : '대기 중'}
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Controls */}
              <div className="flex flex-col gap-3">
                {!isTracking ? (
                  <button
                    onClick={startTracking}
                    className="w-full bg-slate-900 text-white py-5 rounded-[2rem] font-bold text-lg shadow-xl shadow-slate-900/20 flex items-center justify-center gap-3 hover:bg-slate-800 transition-all active:scale-[0.98]"
                  >
                    <Play className="w-6 h-6 fill-current" />
                    측정 시작
                  </button>
                ) : (
                  <div className="flex flex-col gap-2">
                    <button
                      onClick={() => stopTracking(true)}
                      className="w-full bg-red-500 text-white py-5 rounded-[2rem] font-bold text-lg shadow-xl shadow-red-200 flex items-center justify-center gap-3 hover:bg-red-600 transition-all active:scale-[0.98]"
                    >
                      <Square className="w-6 h-6 fill-current" />
                      측정 종료 및 저장
                    </button>
                    <button
                      onClick={() => stopTracking(false)}
                      className="w-full bg-white border border-slate-200 text-slate-500 py-3 rounded-2xl font-bold text-sm hover:bg-slate-50 transition-all"
                    >
                      기록하지 않고 종료 (취소)
                    </button>
                  </div>
                )}

                {error && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-red-50 text-red-600 p-4 rounded-2xl text-xs font-medium border border-red-100 flex items-start gap-2"
                  >
                    <Info className="w-4 h-4 mt-0.5 shrink-0" />
                    {error}
                  </motion.div>
                )}
              </div>

              {/* Info Section */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Info className="w-4 h-4 text-blue-600" />
                  사용 가이드
                </h3>
                <ul className="space-y-3">
                  <li className="flex items-start gap-3 text-xs text-slate-500 leading-relaxed">
                    <div className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 font-bold">1</div>
                    <p><strong>측정 종료:</strong> '측정 종료 및 저장' 버튼을 누르면 현재까지의 기록이 누적 저장됩니다.</p>
                  </li>
                  <li className="flex items-start gap-3 text-xs text-slate-500 leading-relaxed">
                    <div className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 font-bold">2</div>
                    <p><strong>누적 중단:</strong> 이번 측정을 기록에 남기고 싶지 않다면 '기록하지 않고 종료'를 누르세요.</p>
                  </li>
                  <li className="flex items-start gap-3 text-xs text-slate-500 leading-relaxed">
                    <div className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 font-bold">3</div>
                    <p><strong>전체 초기화:</strong> 상단의 회전 화살표 버튼을 누르면 현재 측정값이 0으로 초기화됩니다.</p>
                  </li>
                </ul>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="history"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              {/* Summary Card */}
              <div className="bg-slate-900 rounded-[2rem] p-6 text-white shadow-xl shadow-slate-200">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-lg font-bold">누적 기록 요약</h2>
                  <button 
                    onClick={clearHistory}
                    className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/60"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-white/40 font-bold mb-1">총 이동 거리</p>
                    <p className="text-2xl font-black">{formatDistance(totalHistoryDistance)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-white/40 font-bold mb-1">총 소모 칼로리</p>
                    <p className="text-2xl font-black">{totalHistoryCalories.toFixed(0)} <span className="text-sm font-bold">kcal</span></p>
                  </div>
                </div>
              </div>

              {/* History List */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-400 px-2 flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  최근 기록 ({history.length})
                </h3>
                {history.length === 0 ? (
                  <div className="bg-white rounded-3xl p-12 text-center border border-slate-100">
                    <p className="text-slate-400 text-sm">아직 저장된 기록이 없습니다.</p>
                  </div>
                ) : (
                  history.map((record) => (
                    <div key={record.id} className="bg-white rounded-3xl p-5 border border-slate-200 flex items-center justify-between group">
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                          record.mode === 'golf' ? 'bg-green-50 text-green-600' :
                          record.mode === 'hiking' ? 'bg-orange-50 text-orange-600' :
                          'bg-blue-50 text-blue-600'
                        }`}>
                          {record.mode === 'golf' && <Flag className="w-6 h-6" />}
                          {record.mode === 'hiking' && <Mountain className="w-6 h-6" />}
                          {record.mode === 'straight' && <LocateFixed className="w-6 h-6" />}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {record.mode === 'golf' ? '골프 비거리' : record.mode === 'hiking' ? '등산 추적' : '직선 거리'}
                          </p>
                          <p className="text-[10px] text-slate-400 font-medium">
                            {new Date(record.timestamp).toLocaleString()}
                          </p>
                        </div>
                      </div>
                      <div className="text-right flex items-center gap-4">
                        <div>
                          <p className="text-lg font-black text-slate-900">{formatDistance(record.distance)}</p>
                          <p className="text-[10px] text-slate-400 font-bold uppercase">{record.calories.toFixed(1)} kcal</p>
                        </div>
                        <button 
                          onClick={() => deleteRecord(record.id)}
                          className="p-2 text-slate-300 hover:text-red-500 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <button 
                onClick={() => setView('tracker')}
                className="w-full bg-white border border-slate-200 text-slate-600 py-4 rounded-2xl font-bold text-sm hover:bg-slate-50 transition-colors"
              >
                측정 화면으로 돌아가기
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="max-w-md mx-auto p-8 text-center">
        <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.2em]">
          Blue Starlight Sky • Distance Tracker
        </p>
      </footer>
    </div>
  );
}
