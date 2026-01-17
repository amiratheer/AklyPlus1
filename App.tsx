
import React, { useState, useEffect, useRef } from 'react';
import { UserRole, User, Restaurant, Order, MenuItem, OrderStatus, Review } from './types.ts';
import CustomerView from './components/CustomerView.tsx';
import AdminPanel from './components/AdminPanel.tsx';
import RestaurantDashboard from './components/RestaurantDashboard.tsx';
import KitchenView from './components/KitchenView.tsx';
import DeliveryView from './components/DeliveryView.tsx';
import Login from './components/Login.tsx';
import Signup from './components/Signup.tsx';
import { requestNotificationPermission, sendNotification, playNotificationSound } from './services/notificationService.ts';
import { Store, LogOut, WifiOff, Download, CloudSync, Globe, Zap, BellRing } from 'lucide-react';

const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showSignup, setShowSignup] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [hasNotificationPermission, setHasNotificationPermission] = useState(false);

  const prevOrdersCount = useRef(0);
  const lastOrderStatus = useRef<Record<string, OrderStatus>>({});

  const [users, setUsers] = useState<User[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    requestNotificationPermission().then(setHasNotificationPermission);

    window.addEventListener('online', () => setIsOnline(true));
    window.addEventListener('offline', () => setIsOnline(false));

    const savedUsers = localStorage.getItem('akly_users');
    const savedRes = localStorage.getItem('akly_restaurants');
    const savedOrders = localStorage.getItem('akly_orders');

    if (savedUsers) setUsers(JSON.parse(savedUsers));
    else setUsers([
      { id: 'admin', name: 'أمير أثير', email: 'amiratheer@gmail.com', password: '1234', role: UserRole.ADMIN },
      { id: 'u-owner-1', name: 'صاحب مطعم البرجر', email: 'owner@res.com', password: '123', role: UserRole.OWNER, restaurantId: 'res-1' },
      { id: 'u-cust-1', name: 'أحمد محمود', email: 'customer@test.com', password: '123', role: UserRole.CUSTOMER, address: 'حي المنصور، بغداد', phone: '07701234567' }
    ]);

    if (savedRes) setRestaurants(JSON.parse(savedRes));
    else setRestaurants([{
      id: 'res-1', ownerId: 'u-owner-1', name: 'برجر هاوس', cuisine: 'وجبات سريعة', image: 'https://images.unsplash.com/photo-1571091718767-18b5b1457add?w=500', isFreeDelivery: true, menu: [{ id: 'm1', name: 'كلاسيك برجر', description: 'لحم بقري مشوي مع الجبن', price: 7500, category: 'برجر لحم', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400' }], reviews: [], staff: { kitchenIds: [], deliveryIds: [] }, dailyOrderCount: 0, totalDebt: 0, orderHistory: [], lastResetTimestamp: new Date().toISOString()
    }]);

    if (savedOrders) {
      const parsed = JSON.parse(savedOrders);
      setOrders(parsed);
      prevOrdersCount.current = parsed.length;
    }
    
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (isLoading || !currentUser) return;

    if (orders.length > prevOrdersCount.current) {
      const latestOrder = orders[0];
      if ((currentUser.role === UserRole.OWNER || currentUser.role === UserRole.KITCHEN) && latestOrder.restaurantId === currentUser.restaurantId) {
        sendNotification("طلب جديد! 🍔", `وصل طلب جديد من ${latestOrder.customerName} بقيمة ${latestOrder.total} د.ع`);
        playNotificationSound();
      }
      prevOrdersCount.current = orders.length;
    }

    orders.forEach(order => {
      const prevStatus = lastOrderStatus.current[order.id];
      if (prevStatus && prevStatus !== order.status && currentUser.role === UserRole.CUSTOMER && order.customerId === currentUser.id) {
        let title = "تحديث لطلبك 📦";
        let body = `طلبك الآن في حالة: ${order.status}`;
        if (order.status === 'accepted') body = "تم قبول طلبك، المطبخ بدأ التحضير! 👨‍🍳";
        if (order.status === 'delivering') body = "طلبك في الطريق إليك مع السائق 🛵";
        if (order.status === 'delivered') body = "تم توصيل الطلب، بالعافية! ❤️";
        
        sendNotification(title, body);
        playNotificationSound();
      }
      lastOrderStatus.current[order.id] = order.status;
    });

    localStorage.setItem('akly_users', JSON.stringify(users));
    localStorage.setItem('akly_restaurants', JSON.stringify(restaurants));
    localStorage.setItem('akly_orders', JSON.stringify(orders));
  }, [orders, currentUser, isLoading]);

  const handleLogin = (email: string, pass: string) => {
    const user = users.find(u => u.email === email && u.password === pass);
    if (user) {
      setCurrentUser(user);
      setIsAuthenticated(true);
      requestNotificationPermission();
    } else {
      alert("البيانات غير صحيحة");
    }
  };

  const handlePlaceOrder = (newOrder: Order) => {
    setOrders(prev => [newOrder, ...prev]);
    setIsSyncing(true);
    setTimeout(() => setIsSyncing(false), 1000);
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus, driverId?: string) => {
    setOrders(prev => {
      const updated = prev.map(o => o.id === orderId ? { 
        ...o, status, assignedDriverId: driverId || o.assignedDriverId, 
        history: [...o.history, { status, time: new Date().toLocaleTimeString() }] 
      } : o);
      
      if (status === 'accepted') {
        const order = updated.find(o => o.id === orderId);
        if (order) { 
          setRestaurants(rPrev => rPrev.map(r => r.id === order.restaurantId ? { ...r, dailyOrderCount: r.dailyOrderCount + 1, totalDebt: r.totalDebt + 250 } : r)); 
        }
      }
      return updated;
    });
  };

  if (isLoading) return <div className="h-screen flex items-center justify-center font-black text-orange-600">جاري التحميل...</div>;

  if (!isAuthenticated) return showSignup ? <Signup onSignup={(d) => { const u = {...d, id: `u-${Date.now()}`, role: UserRole.CUSTOMER} as User; setUsers(p => [...p, u]); setCurrentUser(u); setIsAuthenticated(true); }} onToggleLogin={() => setShowSignup(false)} /> : <Login onLogin={handleLogin} onToggleSignup={() => setShowSignup(true)} />;

  return (
    <div className="h-full flex flex-col bg-slate-50 font-['Cairo'] select-none overflow-hidden">
      <header className="bg-white px-6 py-4 flex justify-between items-center border-b border-slate-100 flex-shrink-0 sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="bg-orange-600 p-2.5 rounded-2xl shadow-lg">
            <Store className="text-white w-5 h-5" />
          </div>
          <div className="flex flex-col">
            <h1 className="text-lg font-black text-slate-800 leading-none">أكلي بلس</h1>
            <div className="flex items-center gap-1.5 mt-1">
              <div className={`w-1.5 h-1.5 rounded-full ${isSyncing ? 'bg-indigo-500 animate-ping' : 'bg-green-500'}`}></div>
              <span className={`text-[9px] font-black uppercase ${isSyncing ? 'text-indigo-500' : 'text-green-600'}`}>
                {isSyncing ? 'جاري الإرسال...' : 'سحابي مباشر'}
              </span>
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          {!hasNotificationPermission && (
            <button onClick={() => requestNotificationPermission().then(setHasNotificationPermission)} className="p-2 bg-red-50 text-red-500 rounded-xl animate-pulse" title="تفعيل الإشعارات">
              <BellRing size={18} />
            </button>
          )}
          <button onClick={() => setIsAuthenticated(false)} className="p-2.5 text-slate-300 hover:text-red-500 transition-all">
            <LogOut size={20} />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto no-scrollbar scroll-container">
        <main className="container mx-auto px-4 py-6 max-w-lg">
          {currentUser?.role === UserRole.ADMIN && <AdminPanel restaurants={restaurants} orders={orders} users={users} onAddOwner={(o, r) => { setUsers(p => [...p, {...o as User, id: `u-${Date.now()}`}]); setRestaurants(p => [...p, {...r as Restaurant, id: `r-${Date.now()}`}]); }} onUpdateUserPassword={(id, pass) => setUsers(p => p.map(u => u.id === id ? {...u, password: pass} : u))} onUpdateRestaurant={(id, r) => setRestaurants(p => p.map(res => res.id === id ? {...res, ...r} : res))} onResetDebt={(id) => setRestaurants(p => p.map(res => res.id === id ? {...res, totalDebt: 0} : res))} onLogout={() => setIsAuthenticated(false)} />}
          {currentUser?.role === UserRole.OWNER && <RestaurantDashboard restaurant={restaurants.find(r => r.ownerId === currentUser.id) || restaurants[0]} orders={orders.filter(o => o.restaurantId === currentUser.restaurantId)} onUpdateStatus={updateOrderStatus} onAddStaff={(s) => setUsers(p => [...p, {...s as User, id: `s-${Date.now()}`}])} onUpdateMenu={(m) => setRestaurants(p => p.map(r => r.id === currentUser.restaurantId ? {...r, menu: m} : r))} onUpdateRestaurant={(d) => setRestaurants(p => p.map(r => r.id === currentUser.restaurantId ? {...r, ...d} : r))} users={users.filter(u => u.restaurantId === currentUser.restaurantId)} onLogout={() => setIsAuthenticated(false)} />}
          {currentUser?.role === UserRole.KITCHEN && <KitchenView orders={orders.filter(o => o.restaurantId === currentUser.restaurantId && (o.status === 'accepted' || o.status === 'preparing'))} onUpdateStatus={updateOrderStatus} onLogout={() => setIsAuthenticated(false)} />}
          {currentUser?.role === UserRole.DELIVERY && <DeliveryView orders={orders.filter(o => o.restaurantId === currentUser.restaurantId && (o.status === 'prepared' || (o.status === 'delivering' && o.assignedDriverId === currentUser.id)))} driverId={currentUser.id} onUpdateStatus={updateOrderStatus} onLogout={() => setIsAuthenticated(false)} />}
          {currentUser?.role === UserRole.CUSTOMER && <CustomerView restaurants={restaurants} user={currentUser} orders={orders.filter(o => o.customerId === currentUser.id)} onPlaceOrder={handlePlaceOrder} onAddReview={(id, rev) => setRestaurants(p => p.map(r => r.id === id ? {...r, reviews: [rev, ...r.reviews]} : r))} onLogout={() => setIsAuthenticated(false)} />}
        </main>
      </div>
    </div>
  );
};

export default App;
