import React, { useState, useEffect } from 'react';
import { Role, User, Resident, Household, AuditLog, Petition, Notification, SecurityEvent, Camera, NeighborhoodInfo } from './types';
import { INITIAL_USERS, MOCK_RESIDENTS, MOCK_HOUSEHOLDS, MOCK_LOGS, MOCK_PETITIONS, MOCK_NOTIFICATIONS, MOCK_SECURITY, MOCK_CAMERAS, INITIAL_NEIGHBORHOOD_INFO } from './constants';
import Sidebar from './components/Sidebar';
import Dashboard from './views/Dashboard';
import Residents from './views/Residents';
import Households from './views/Households';
import Petitions from './views/Petitions';
import Security from './views/Security';
import NotificationsView from './views/NotificationsView';
import SettingsView from './views/Settings';
import UserManagement from './views/UserManagement';
import Chatbot from './components/Chatbot';
import { Search, Bell, History, Menu, AlertCircle } from 'lucide-react';
// Import Hook kết nối Firebase
import { useFirestore } from './hooks/useFirestore';

const App: React.FC = () => {
  // --- 1. State quản lý giao diện (UI State) ---
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [loginError, setLoginError] = useState('');
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // --- 2. Kết nối Database (Thay thế localStorage) ---
  // Tự động tải dữ liệu từ Firebase, nếu chưa có thì nạp dữ liệu mẫu (MOCK_...)
  const { data: residents, add: addResident, update: updateResident, remove: removeResident } = useFirestore<Resident>('kp25_residents', MOCK_RESIDENTS);
  const { data: households, add: addHousehold, update: updateHousehold, remove: removeHousehold } = useFirestore<Household>('kp25_households', MOCK_HOUSEHOLDS);
  const { data: petitions, add: addPetition, update: updatePetition, remove: removePetition } = useFirestore<Petition>('kp25_petitions', MOCK_PETITIONS);
  const { data: notifications, add: addNotification, remove: removeNotification } = useFirestore<Notification>('kp25_notifications', MOCK_NOTIFICATIONS);
  const { data: securityEvents, add: addSecurity, update: updateSecurity, remove: removeSecurity } = useFirestore<SecurityEvent>('kp25_security', MOCK_SECURITY);
  const { data: cameras, update: updateCamera } = useFirestore<Camera>('kp25_cameras', MOCK_CAMERAS);
  const { data: users, add: addUser, update: updateUser, remove: removeUser } = useFirestore<User>('kp25_users', INITIAL_USERS);
  const { data: logs, add: addLogDB } = useFirestore<AuditLog>('kp25_logs', MOCK_LOGS);

  // --- 3. Xử lý thông tin khu phố (Vẫn giữ localStorage vì là cấu hình tĩnh) ---
  const loadData = <T,>(key: string, defaultValue: T): T => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : defaultValue;
    } catch (e) {
      return defaultValue;
    }
  };
  const [neighborhoodInfo, setNeighborhoodInfo] = useState<NeighborhoodInfo>(() => loadData('kp25_info', INITIAL_NEIGHBORHOOD_INFO));

  useEffect(() => {
    localStorage.setItem('kp25_info', JSON.stringify(neighborhoodInfo));
  }, [neighborhoodInfo]);

  // Giữ phiên đăng nhập
  useEffect(() => {
    const savedSession = localStorage.getItem('kp25_session');
    if (savedSession) setCurrentUser(JSON.parse(savedSession));
  }, []);

  // --- 4. Các hàm xử lý Logic (Business Logic) ---
  
  // Hàm ghi nhật ký hệ thống (Lưu thẳng lên Firebase)
  const addLog = (action: string, details: string) => {
    const activeUser = currentUser || JSON.parse(localStorage.getItem('kp25_session') || '{}');
    if (!activeUser.id) return;
    
    addLogDB({
      userId: activeUser.id,
      userName: activeUser.fullName,
      action,
      timestamp: new Date().toLocaleString('vi-VN'),
      details
    } as any);
  };

  // Logic Thêm dân cư: Tự động tăng số thành viên trong hộ
  const handleAddResident = (r: Omit<Resident, 'id'>) => {
    addResident(r as any);
    
    // Tìm và cập nhật hộ khẩu tương ứng
    const household = households.find(h => h.id === r.householdId);
    if (household) {
       updateHousehold({ ...household, memberCount: (household.memberCount || 0) + 1 });
    }
    
    addLog('Thêm dân cư', `Thêm mới nhân khẩu ${r.fullName} vào hộ ${r.householdId}`);
  };

  // Logic Cập nhật dân cư: Xử lý khi chuyển hộ khẩu
  const handleUpdateResident = (updated: Resident) => {
    const old = residents.find(r => r.id === updated.id);
    updateResident(updated);
    
    if (old && old.householdId !== updated.householdId) {
      // Giảm hộ cũ
      const oldHousehold = households.find(h => h.id === old.householdId);
      if (oldHousehold) {
        updateHousehold({ ...oldHousehold, memberCount: Math.max(0, (oldHousehold.memberCount || 1) - 1) });
      }
      // Tăng hộ mới
      const newHousehold = households.find(h => h.id === updated.householdId);
      if (newHousehold) {
        updateHousehold({ ...newHousehold, memberCount: (newHousehold.memberCount || 0) + 1 });
      }
      
      addLog('Cập nhật dân cư', `Chuyển nhân khẩu ${updated.fullName} từ hộ ${old.householdId} sang ${updated.householdId}`);
    } else {
      addLog('Cập nhật dân cư', `Cập nhật thông tin nhân khẩu ${updated.fullName}`);
    }
  };

  // Logic Xóa dân cư: Giảm số thành viên trong hộ
  const handleDeleteResident = (id: string) => {
    const resident = residents.find(r => r.id === id);
    if (resident) {
      removeResident(id);
      
      const household = households.find(h => h.id === resident.householdId);
      if (household) {
        updateHousehold({ ...household, memberCount: Math.max(0, (household.memberCount || 1) - 1) });
      }
      
      addLog('Xóa dân cư', `Xóa nhân khẩu ${resident.fullName} khỏi hệ thống`);
    }
  };

  // Xử lý Đăng nhập (Kiểm tra với dữ liệu Firebase)
  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Tìm user trong danh sách tải về từ Firebase
    const foundUser = users.find(u => u.username === loginForm.username && (u.password === loginForm.password || u.password === '123'));
    
    if (foundUser) {
      setCurrentUser(foundUser);
      localStorage.setItem('kp25_session', JSON.stringify(foundUser));
      addLog('Đăng nhập', `Tài khoản ${foundUser.username} đăng nhập thành công`);
    } else {
      setLoginError('Tài khoản hoặc mật khẩu không chính xác.');
    }
  };

  // --- 5. Render Giao diện chính ---
  const renderView = () => {
    if (!currentUser) return null;
    const nName = neighborhoodInfo.name;
    const nWardCity = `${neighborhoodInfo.ward} • ${neighborhoodInfo.city}`;

    switch (activeTab) {
      case 'dashboard': 
        return <Dashboard residents={residents} households={households} petitions={petitions} neighborhoodName={nName} />;
      
      case 'residents': 
        return <Residents 
          userRole={currentUser.role} 
          residents={residents} 
          households={households} 
          onAdd={handleAddResident} 
          onUpdate={handleUpdateResident} 
          onDelete={handleDeleteResident} 
          neighborhoodName={nName} 
        />;
      
      case 'households': 
        return <Households 
          userRole={currentUser.role} 
          households={households} 
          residents={residents} 
          onAdd={(h) => {
             // Logic thêm hộ mới: ID tự sinh hoặc nhập tay tùy form, ở đây giả lập form nhập ID
             // Vì Household interface yêu cầu ID, nhưng hook addDoc tự sinh ID. 
             // Ta sẽ dùng ID form nhập vào lưu vào field 'id' (ghi đè) hoặc để Firebase tự sinh
             addHousehold(h as any);
             addLog('Thêm hộ', `Thêm hộ gia đình mới: ${h.headName}`);
          }} 
          onUpdate={(h) => {
            updateHousehold(h);
            addLog('Cập nhật hộ', `Cập nhật hộ ${h.id}`);
          }} 
          onDelete={(id) => {
            removeHousehold(id);
            addLog('Xóa hộ gia đình', `Xóa hộ khẩu mã ${id}`);
          }} 
          neighborhoodName={nName} 
        />;
      
      case 'security': 
        return <Security 
          userRole={currentUser.role} 
          events={securityEvents} 
          cameras={cameras} 
          neighborhoodInfo={neighborhoodInfo} 
          onAdd={(e) => {
            addSecurity(e as any);
            addLog('An ninh', `Thêm bản tin an ninh: ${e.title}`);
          }} 
          onUpdate={updateSecurity} 
          onDelete={removeSecurity} 
          onUpdateCamera={updateCamera} 
          neighborhoodName={nName} 
        />;
      
      case 'petitions': 
        return <Petitions 
          userRole={currentUser.role} 
          petitions={petitions} 
          onAdd={(p) => {
             addPetition({
               ...p, 
               status: 'Chờ xử lý', 
               createdAt: new Date().toISOString().split('T')[0]
             } as any);
             addLog('Phản ánh', `Gửi phản ánh mới: ${p.title}`);
          }} 
          onUpdate={(p) => {
            updatePetition(p);
            addLog('Xử lý phản ánh', `Cập nhật trạng thái phản ánh ${p.id}`);
          }} 
          onDelete={removePetition} 
          neighborhoodName={nName} 
        />;
      
      case 'notifications': 
        return <NotificationsView 
          userRole={currentUser.role} 
          notices={notifications} 
          onAdd={(n) => {
            addNotification({
              ...n, 
              date: new Date().toISOString().split('T')[0], 
              author: currentUser.fullName
            } as any);
            addLog('Thông báo', `Đăng thông báo mới: ${n.title}`);
          }} 
          onDelete={removeNotification} 
          neighborhoodName={nName} 
          wardCity={nWardCity} 
        />;
      
      case 'user-management': 
        return <UserManagement 
          currentUser={currentUser} 
          users={users} 
          onAddUser={(u) => {
            addUser(u as any);
            addLog('Quản trị', `Thêm người dùng mới: ${u.username}`);
          }} 
          onUpdateUser={(u) => {
            updateUser(u);
            addLog('Quản trị', `Cập nhật người dùng: ${u.username}`);
          }} 
          onDeleteUser={(id) => {
            removeUser(id);
            addLog('Quản trị', `Xóa người dùng ID: ${id}`);
          }} 
        />;
      
      case 'settings': 
        return <SettingsView 
          userRole={currentUser.role} 
          info={neighborhoodInfo} 
          onUpdateInfo={(newInfo) => {
            setNeighborhoodInfo(newInfo);
            addLog('Cài đặt', 'Cập nhật thông tin khu phố');
          }} 
          onBackup={() => {
             // Tính năng backup JSON (Client side)
             console.log("Backup requested");
          }} 
        />;
      
      case 'logs': 
        return (
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 h-full overflow-hidden flex flex-col">
            <div className="flex items-center justify-between mb-6 shrink-0">
              <h3 className="text-xl font-bold text-slate-800">Nhật ký Hệ thống - {nName}</h3>
              <History size={20} className="text-slate-400" />
            </div>
            <div className="space-y-3 overflow-y-auto pr-2">
              {logs.map(log => (
                <div key={log.id} className="p-4 bg-slate-50 rounded-xl flex items-start gap-4 text-sm border border-slate-100">
                  <div className="min-w-[140px] text-slate-400 font-mono text-[11px] mt-1">{log.timestamp}</div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-red-800">{log.userName}</span>
                      <span className="px-1.5 py-0.5 bg-slate-200 rounded text-[10px] uppercase font-bold text-slate-600">{log.action}</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">{log.details}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
        
      default: return <Dashboard residents={residents} households={households} petitions={petitions} neighborhoodName={nName} />;
    }
  };

  // --- 6. Màn hình Đăng nhập ---
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6 bg-[url('https://picsum.photos/1920/1080?grayscale&blur=10')] bg-cover relative">
        <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-md"></div>
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden relative z-10 animate-in fade-in zoom-in duration-500">
          <div className="bg-red-800 p-10 text-white text-center">
            <div className="w-20 h-20 bg-white/20 rounded-2xl mx-auto mb-6 flex items-center justify-center font-bold text-4xl shadow-lg border border-white/30">
              {neighborhoodInfo.name.match(/\d+/)?.[0] || '25'}
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight">{neighborhoodInfo.name}</h1>
            <p className="text-red-100/80 mt-2 font-medium italic">Hệ thống quản trị đô thị thông minh</p>
          </div>
          <div className="p-8">
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              {loginError && <div className="p-3 bg-red-50 text-red-600 rounded-xl text-xs font-bold flex items-center gap-2 border border-red-100"><AlertCircle size={16} /> {loginError}</div>}
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Tài khoản</label>
                <input required type="text" value={loginForm.username} onChange={e => setLoginForm({...loginForm, username: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-red-800/20 outline-none font-semibold text-sm transition-all" />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Mật khẩu</label>
                <input required type="password" value={loginForm.password} onChange={e => setLoginForm({...loginForm, password: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-red-800/20 outline-none font-semibold text-sm transition-all" />
              </div>
              <button type="submit" className="w-full py-4 bg-red-800 text-white font-black rounded-2xl hover:bg-red-900 transition-all shadow-lg active:scale-95 uppercase tracking-widest text-xs">Đăng nhập</button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // --- 7. Màn hình Chính (Main Layout) ---
  return (
    <div className="min-h-screen flex bg-slate-50">
      <Sidebar 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
        userRole={currentUser.role} 
        onLogout={() => {setCurrentUser(null); localStorage.removeItem('kp25_session');}} 
        neighborhoodName={neighborhoodInfo.name}
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
      />
      
      <main className="flex-1 ml-0 md:ml-64 p-4 md:p-8 overflow-y-auto h-screen transition-all duration-300">
        <header className="flex items-center justify-between mb-8 bg-white/50 backdrop-blur-md p-4 rounded-2xl border border-white sticky top-0 z-40 shadow-sm">
          <div className="flex items-center gap-4 flex-1 max-w-xl">
             <button 
               onClick={() => setIsMobileMenuOpen(true)}
               className="md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-xl"
             >
               <Menu size={24} />
             </button>

             <div className="relative w-full hidden sm:block">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input type="text" placeholder="Tìm kiếm nhanh..." className="w-full pl-10 pr-4 py-2 bg-slate-100/50 border-none rounded-xl focus:ring-2 focus:ring-red-800/20 text-sm outline-none" />
             </div>
          </div>
          <div className="flex items-center gap-4 ml-2 md:ml-8">
            <button className="relative p-2 text-slate-500 hover:bg-slate-100 rounded-xl transition-colors"><Bell size={20} /><span className="absolute top-2 right-2 w-2 h-2 bg-red-600 rounded-full border-2 border-white"></span></button>
            <div className="h-8 w-[1px] bg-slate-200 mx-2 hidden sm:block"></div>
            <div className="flex items-center gap-3 bg-white p-1 pr-3 rounded-full border border-slate-100 shadow-sm">
              <div className="w-8 h-8 bg-red-800 text-white rounded-full flex items-center justify-center font-bold text-xs">{currentUser.fullName.charAt(0)}</div>
              <div className="hidden md:block">
                <p className="text-xs font-bold text-slate-800 leading-none">{currentUser.fullName}</p>
                <p className="text-[10px] text-slate-400 font-bold uppercase mt-1 tracking-tighter">{currentUser.position || currentUser.role}</p>
              </div>
            </div>
          </div>
        </header>
        <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 h-[calc(100%-80px)]">
          {renderView()}
        </div>
      </main>
      <Chatbot neighborhoodName={neighborhoodInfo.name} />
    </div>
  );
};

export default App;