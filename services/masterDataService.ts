
import { DistributionCenter, MMDC, LastMileDC, RiderProfile, UserRole, RiderCapacityProfile, SYSTEM_HARD_CAPS, User } from '../types';
import { authService } from './authService';
import { complianceService } from './complianceService';

// Keys
const DC_KEY = 'fendex_dcs_db';
const MMDC_KEY = 'fendex_mmdcs_db';
const LMDC_KEY = 'fendex_lmdcs_db';
const RIDER_KEY = 'fendex_riders_db';
const RIDER_CAPACITY_KEY = 'fendex_rider_capacity_db';

// DB Accessors
const getDb = <T>(key: string): T[] => {
  const stored = localStorage.getItem(key);
  return stored ? JSON.parse(stored) : [];
};

const saveDb = <T>(key: string, data: T[]) => {
  localStorage.setItem(key, JSON.stringify(data));
};

// Seed Data Helpers
const seedIfNeeded = () => {
  if (getDb(DC_KEY).length === 0) {
    saveDb(DC_KEY, [
      { id: '1', code: 'DC001', name: 'North Region Hub', city: 'New Delhi', state: 'Delhi', status: 'Active' },
      { id: '2', code: 'DC002', name: 'West Region Hub', city: 'Mumbai', state: 'Maharashtra', status: 'Active' },
    ]);
  }
  if (getDb(MMDC_KEY).length === 0) {
    saveDb(MMDC_KEY, [
      { id: 'M1', code: 'MM001', name: 'Delhi Central MMDC', linkedDcId: '1', city: 'New Delhi', status: 'Active', managerName: 'Amit MM', phone: '9988776655' },
    ]);
  }
};

export const masterDataService = {
  // --- Regional DCs ---
  getDCs: async (): Promise<DistributionCenter[]> => {
    seedIfNeeded();
    await new Promise(resolve => setTimeout(resolve, 300));
    return getDb(DC_KEY);
  },
  saveDC: async (dc: DistributionCenter): Promise<void> => {
    await new Promise(resolve => setTimeout(resolve, 300));
    const dcs = getDb<DistributionCenter>(DC_KEY);
    if (dc.id) {
      const idx = dcs.findIndex(d => d.id === dc.id);
      if (idx !== -1) dcs[idx] = dc;
    } else {
      const newDC = { ...dc, id: Math.random().toString(36).substr(2, 9) };
      dcs.push(newDC);
    }
    saveDb(DC_KEY, dcs);
  },
  toggleDCStatus: async (id: string): Promise<void> => {
    const dcs = getDb<DistributionCenter>(DC_KEY);
    const dc = dcs.find(d => d.id === id);
    if (dc) {
      dc.status = dc.status === 'Active' ? 'Inactive' : 'Active';
      saveDb(DC_KEY, dcs);
    }
  },

  // --- MMDCs (Mid-Mile) ---
  getMMDCs: async (): Promise<MMDC[]> => {
    seedIfNeeded();
    await new Promise(resolve => setTimeout(resolve, 300));
    return getDb(MMDC_KEY);
  },
  saveMMDC: async (mmdc: MMDC): Promise<void> => {
    const mmdcs = getDb<MMDC>(MMDC_KEY);
    let finalMMDC = mmdc;

    if (mmdc.id) {
      const idx = mmdcs.findIndex(m => m.id === mmdc.id);
      if (idx !== -1) mmdcs[idx] = mmdc;
    } else {
      finalMMDC = { ...mmdc, id: 'MM' + Math.random().toString(36).substr(2, 6).toUpperCase() };
      mmdcs.push(finalMMDC);
    }
    saveDb(MMDC_KEY, mmdcs);
    // REMOVED: Auto-User Creation. Founder must create login separately.
  },
  
  // --- LMDCs (Last-Mile) ---
  getLMDCs: async (): Promise<LastMileDC[]> => {
    await new Promise(resolve => setTimeout(resolve, 300));
    return getDb(LMDC_KEY);
  },
  saveLMDC: async (lmdc: LastMileDC): Promise<void> => {
    const lmdcs = getDb<LastMileDC>(LMDC_KEY);
    let finalLMDC = lmdc;

    if (lmdc.id) {
      const idx = lmdcs.findIndex(l => l.id === lmdc.id);
      if (idx !== -1) lmdcs[idx] = lmdc;
    } else {
      finalLMDC = { ...lmdc, id: 'LM' + Math.random().toString(36).substr(2, 6).toUpperCase() };
      lmdcs.push(finalLMDC);
    }
    saveDb(LMDC_KEY, lmdcs);
    // REMOVED: Auto-User Creation.
  },
  toggleLMDCStatus: async (id: string): Promise<void> => {
    const lmdcs = getDb<LastMileDC>(LMDC_KEY);
    const lmdc = lmdcs.find(l => l.id === id);
    if (lmdc) {
      lmdc.status = lmdc.status === 'Active' ? 'Inactive' : 'Active';
      saveDb(LMDC_KEY, lmdcs);
    }
  },

  // --- Riders ---
  getRiders: async (): Promise<RiderProfile[]> => {
    await new Promise(resolve => setTimeout(resolve, 300));
    const riders = getDb<RiderProfile>(RIDER_KEY);
    const caps = getDb<RiderCapacityProfile>(RIDER_CAPACITY_KEY);
    
    // Merge capacity data into riders for UI display
    return riders.map(r => ({
       ...r,
       capacityProfile: caps.find(c => c.riderId === r.id) || {
          riderId: r.id,
          maxFwd: SYSTEM_HARD_CAPS.FWD,
          maxFm: SYSTEM_HARD_CAPS.FM,
          maxRvp: SYSTEM_HARD_CAPS.RVP,
          isOverridden: false
       }
    }));
  },
  saveRider: async (rider: RiderProfile): Promise<void> => {
    const riders = getDb<RiderProfile>(RIDER_KEY);
    let finalRider = rider;

    if (rider.id) {
      const idx = riders.findIndex(r => r.id === rider.id);
      if (idx !== -1) riders[idx] = rider;
    } else {
      finalRider = { ...rider, id: 'R' + Math.floor(1000 + Math.random() * 9000).toString() };
      riders.push(finalRider);
    }
    saveDb(RIDER_KEY, riders);
    // REMOVED: Auto-User Creation.
  },
  toggleRiderStatus: async (id: string): Promise<void> => {
    const riders = getDb<RiderProfile>(RIDER_KEY);
    const rider = riders.find(r => r.id === id);
    if (rider) {
      rider.status = rider.status === 'Active' ? 'Inactive' : 'Active';
      saveDb(RIDER_KEY, riders);
    }
  },

  // --- RIDER CAPACITY ENGINE ---
  getRiderCapacity: async (riderId: string): Promise<RiderCapacityProfile> => {
     const db = getDb<RiderCapacityProfile>(RIDER_CAPACITY_KEY);
     const profile = db.find(p => p.riderId === riderId);
     
     if (profile) return profile;

     // Return Default Hard Caps
     return {
        riderId,
        maxFwd: SYSTEM_HARD_CAPS.FWD,
        maxFm: SYSTEM_HARD_CAPS.FM,
        maxRvp: SYSTEM_HARD_CAPS.RVP,
        isOverridden: false
     };
  },

  updateRiderCapacity: async (user: User, profile: RiderCapacityProfile): Promise<void> => {
     authService.requireRole(user, UserRole.FOUNDER); // Strict Role Lock

     const db = getDb<RiderCapacityProfile>(RIDER_CAPACITY_KEY);
     const idx = db.findIndex(p => p.riderId === profile.riderId);
     
     const updatedProfile = {
        ...profile,
        isOverridden: true,
        updatedBy: user.id,
        updatedAt: new Date().toISOString()
     };

     if (idx !== -1) {
        db[idx] = updatedProfile;
     } else {
        db.push(updatedProfile);
     }
     
     saveDb(RIDER_CAPACITY_KEY, db);

     await complianceService.logEvent(
        'CAPACITY_OP',
        user,
        `Updated Capacity for Rider ${profile.riderId}`,
        { fwd: profile.maxFwd, fm: profile.maxFm, rvp: profile.maxRvp }
     );
  }
};
