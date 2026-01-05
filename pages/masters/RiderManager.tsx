
import React, { useEffect, useState } from 'react';
import { Layout } from '../../components/Layout';
import { Table } from '../../components/Table';
import { Modal } from '../../components/Modal';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { masterDataService } from '../../services/masterDataService';
import { RiderProfile, LastMileDC, UserRole, RiderCapacityProfile, SYSTEM_HARD_CAPS } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { Plus, CreditCard, Settings, AlertTriangle, ShieldCheck, User, Upload, Lock, FileText, CheckCircle } from 'lucide-react';

export const RiderManager: React.FC = () => {
  const { user } = useAuth();
  const [riders, setRiders] = useState<RiderProfile[]>([]);
  const [lmdcs, setLmdcs] = useState<LastMileDC[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCapacityModalOpen, setIsCapacityModalOpen] = useState(false);
  
  // Onboarding Wizard State
  const [step, setStep] = useState(1);
  const [currentRider, setCurrentRider] = useState<Partial<RiderProfile>>({});
  
  // Capacity State
  const [capacityProfile, setCapacityProfile] = useState<RiderCapacityProfile>({
     riderId: '',
     maxFwd: SYSTEM_HARD_CAPS.FWD,
     maxFm: SYSTEM_HARD_CAPS.FM,
     maxRvp: SYSTEM_HARD_CAPS.RVP,
     isOverridden: false
  });
  
  // Permissions
  const isFounder = user?.role === UserRole.FOUNDER;
  const isLMDC = user?.role === UserRole.LMDC_MANAGER;
  const canEdit = isLMDC; 
  const canOverride = isFounder;

  const loadData = async () => {
    setLoading(true);
    const [riderData, lmdcData] = await Promise.all([
      masterDataService.getRiders(),
      masterDataService.getLMDCs()
    ]);
    
    // LMDC sees strictly own riders
    if (isLMDC && user.linkedEntityId) {
       setRiders(riderData.filter(r => r.linkedLmdcId === user.linkedEntityId));
    } else {
       setRiders(riderData); // Founder sees all
    }
    
    setLmdcs(lmdcData);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const handleSave = async () => {
    // Final Validation before save
    if (!currentRider.name || !currentRider.phone || !currentRider.address || !currentRider.linkedLmdcId) {
       alert("Basic details missing.");
       return;
    }
    if (!currentRider.panNumber || !currentRider.panProofUrl) {
       alert("PAN details mandatory.");
       return;
    }
    if (!currentRider.bankAccount || !currentRider.ifsc || !currentRider.bankProofUrl) {
       alert("Bank details mandatory.");
       return;
    }

    // Force Status based on completeness (Strict Mode: Must be complete to exist)
    const finalRider = {
       ...currentRider,
       status: currentRider.status || 'Active' // If flow complete, default Active
    } as RiderProfile;
    
    await masterDataService.saveRider(finalRider);
    setIsModalOpen(false);
    loadData();
  };

  const handleSaveCapacity = async () => {
     if (!user || !capacityProfile.riderId) return;
     try {
        await masterDataService.updateRiderCapacity(user, capacityProfile);
        setIsCapacityModalOpen(false);
        loadData();
     } catch (e: any) { alert(e.message); }
  };

  const openNew = () => {
    // If LMDC, auto-link
    const initialLmdc = isLMDC ? user?.linkedEntityId : '';
    setCurrentRider({ status: 'Draft', linkedLmdcId: initialLmdc });
    setStep(1);
    setIsModalOpen(true);
  };

  const openEdit = (rider: RiderProfile) => {
    setCurrentRider({ ...rider });
    setStep(1);
    setIsModalOpen(true);
  };

  const openCapacity = (rider: RiderProfile) => {
     const profile = rider.capacityProfile || {
        riderId: rider.id,
        maxFwd: SYSTEM_HARD_CAPS.FWD,
        maxFm: SYSTEM_HARD_CAPS.FM,
        maxRvp: SYSTEM_HARD_CAPS.RVP,
        isOverridden: false
     };
     setCapacityProfile(profile);
     setIsCapacityModalOpen(true);
  };

  const handleToggleStatus = async (rider: RiderProfile) => {
    if (!canEdit) return;
    await masterDataService.toggleRiderStatus(rider.id);
    loadData();
  };

  const getLMDCName = (id: string) => lmdcs.find(l => l.id === id)?.name || 'Unknown';

  // Masking Helper
  const mask = (val?: string) => {
     if (!val) return '-';
     if (val.length < 4) return '***';
     return '****' + val.slice(-4);
  };

  return (
    <Layout>
      <div className="mb-6 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center">
             <User className="mr-3 h-8 w-8 text-brand-600" /> Rider Fleet
          </h1>
          <p className="text-sm text-gray-500 mt-1">
             {isLMDC ? 'Onboard and manage your station fleet' : 'Network-wide Rider Registry'}
          </p>
        </div>
        {canEdit && (
          <Button onClick={openNew} className="w-auto">
            <Plus className="h-4 w-4 mr-2" />
            Onboard Rider
          </Button>
        )}
      </div>

      <Table<RiderProfile>
        data={riders}
        isLoading={loading}
        columns={[
          { header: 'ID', accessor: 'id', className: 'w-20 font-mono text-gray-500' },
          { header: 'Name', accessor: 'name' },
          { header: 'Phone', accessor: 'phone' },
          { header: 'Station', accessor: (row) => getLMDCName(row.linkedLmdcId) },
          { 
             header: 'Banking', 
             accessor: (row) => (
                <div className="text-xs">
                   <p>PAN: {mask(row.panNumber)}</p>
                   <p>ACC: {mask(row.bankAccount)}</p>
                </div>
             )
          },
          { 
            header: 'Status', 
            accessor: (row) => (
              <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                 row.status === 'Active' ? 'bg-green-100 text-green-800' : 
                 row.status === 'Draft' ? 'bg-yellow-100 text-yellow-800' :
                 'bg-red-100 text-red-800'
              }`}>
                {row.status}
              </span>
            )
          },
        ]}
        actions={(row) => (
           <div className="flex justify-end gap-2">
              {canOverride && (
                 <button onClick={() => openCapacity(row)} className="text-purple-600 hover:text-purple-800 font-bold text-xs flex items-center border border-purple-200 px-2 py-1 rounded">
                    <Settings className="h-3 w-3 mr-1" /> Limits
                 </button>
              )}
              {canEdit && (
                 <>
                    <button onClick={() => openEdit(row)} className="text-brand-600 hover:text-brand-900 font-bold text-xs border border-brand-200 px-2 py-1 rounded">
                       Edit
                    </button>
                    {/* Only show disable if fully onboarded (Active) */}
                    {row.status !== 'Draft' && (
                       <button onClick={() => handleToggleStatus(row)} className={`${row.status === 'Active' ? 'text-red-600' : 'text-green-600'} font-bold text-xs border border-gray-200 px-2 py-1 rounded`}>
                          {row.status === 'Active' ? 'Disable' : 'Enable'}
                       </button>
                    )}
                 </>
              )}
           </div>
        )}
      />

      {/* RIDER ONBOARDING WIZARD */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={currentRider.id ? 'Edit Rider Profile' : 'Onboard New Rider'}
      >
         <div className="mb-4">
            {/* Stepper UI */}
            <div className="flex items-center justify-between mb-6 px-2">
               <div className={`flex flex-col items-center ${step >= 1 ? 'text-brand-600' : 'text-gray-400'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold mb-1 ${step >= 1 ? 'bg-brand-100' : 'bg-gray-100'}`}>1</div>
                  <span className="text-[10px] font-bold uppercase">Basic</span>
               </div>
               <div className={`h-1 flex-1 mx-2 ${step >= 2 ? 'bg-brand-600' : 'bg-gray-200'}`}></div>
               <div className={`flex flex-col items-center ${step >= 2 ? 'text-brand-600' : 'text-gray-400'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold mb-1 ${step >= 2 ? 'bg-brand-100' : 'bg-gray-100'}`}>2</div>
                  <span className="text-[10px] font-bold uppercase">PAN</span>
               </div>
               <div className={`h-1 flex-1 mx-2 ${step >= 3 ? 'bg-brand-600' : 'bg-gray-200'}`}></div>
               <div className={`flex flex-col items-center ${step >= 3 ? 'text-brand-600' : 'text-gray-400'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold mb-1 ${step >= 3 ? 'bg-brand-100' : 'bg-gray-100'}`}>3</div>
                  <span className="text-[10px] font-bold uppercase">Bank</span>
               </div>
            </div>

            <form className="space-y-4">
               {/* STEP 1: BASIC */}
               {step === 1 && (
                  <div className="space-y-4 animate-fade-in-up">
                     <Input label="Full Name" value={currentRider.name || ''} onChange={e => setCurrentRider({...currentRider, name: e.target.value})} required placeholder="As per Aadhaar" />
                     <div className="grid grid-cols-2 gap-4">
                        <Input label="Mobile (Login ID)" value={currentRider.phone || ''} onChange={e => setCurrentRider({...currentRider, phone: e.target.value})} required placeholder="10-digit" />
                        <Input label="Alt Mobile" value={currentRider.altPhone || ''} onChange={e => setCurrentRider({...currentRider, altPhone: e.target.value})} placeholder="Optional" />
                     </div>
                     <Input label="Current Address" value={currentRider.address || ''} onChange={e => setCurrentRider({...currentRider, address: e.target.value})} required />
                     
                     <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Station (LMDC)</label>
                        <select 
                           className="w-full border rounded p-2 bg-gray-100 cursor-not-allowed" 
                           value={currentRider.linkedLmdcId || ''} 
                           disabled={true}
                        >
                           {lmdcs.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                        </select>
                        <p className="text-xs text-gray-500 mt-1">Locked to your station.</p>
                     </div>

                     <div className="pt-4 flex justify-end">
                        <Button 
                           type="button" 
                           onClick={() => {
                              if(currentRider.name && currentRider.phone && currentRider.address) setStep(2);
                              else alert("Fill all mandatory fields.");
                           }}
                        >
                           Next: PAN Details
                        </Button>
                     </div>
                  </div>
               )}

               {/* STEP 2: PAN */}
               {step === 2 && (
                  <div className="space-y-4 animate-fade-in-up">
                     <div className="bg-yellow-50 p-3 rounded text-xs text-yellow-800 flex items-start">
                        <ShieldCheck className="h-4 w-4 mr-2 flex-shrink-0" />
                        <p>PAN is mandatory for tax compliance. Ensure name matches Basic Details.</p>
                     </div>
                     <Input label="PAN Number" value={currentRider.panNumber || ''} onChange={e => setCurrentRider({...currentRider, panNumber: e.target.value.toUpperCase()})} required placeholder="ABCDE1234F" />
                     <Input label="Name on PAN" value={currentRider.panName || ''} onChange={e => setCurrentRider({...currentRider, panName: e.target.value})} required />
                     
                     <div className="border-2 border-dashed border-gray-300 rounded p-4 text-center cursor-pointer hover:bg-gray-50">
                        <Upload className="h-6 w-6 mx-auto text-gray-400 mb-2" />
                        <p className="text-sm text-gray-600">
                           {currentRider.panProofUrl ? <span className="text-green-600 font-bold">File Uploaded</span> : 'Upload PAN Card Image'}
                        </p>
                        <input 
                           type="file" 
                           className="hidden" 
                           id="pan-upload" 
                           onChange={(e) => {
                              if(e.target.files?.[0]) setCurrentRider({...currentRider, panProofUrl: 'mock_url_pan.jpg'});
                           }}
                        />
                        <label htmlFor="pan-upload" className="absolute inset-0 cursor-pointer"></label>
                     </div>

                     <div className="pt-4 flex justify-between">
                        <Button type="button" variant="secondary" onClick={() => setStep(1)} className="w-auto">Back</Button>
                        <Button 
                           type="button" 
                           onClick={() => {
                              if(currentRider.panNumber && currentRider.panName && currentRider.panProofUrl) setStep(3);
                              else alert("PAN Details & Upload Mandatory.");
                           }}
                        >
                           Next: Bank Details
                        </Button>
                     </div>
                  </div>
               )}

               {/* STEP 3: BANK */}
               {step === 3 && (
                  <div className="space-y-4 animate-fade-in-up">
                     <div className="bg-blue-50 p-3 rounded text-xs text-blue-800 flex items-start">
                        <CreditCard className="h-4 w-4 mr-2 flex-shrink-0" />
                        <p>Bank details required for payout. Must be own account.</p>
                     </div>
                     <Input label="Account Holder Name" value={currentRider.accountHolderName || ''} onChange={e => setCurrentRider({...currentRider, accountHolderName: e.target.value})} required />
                     <Input label="Account Number" value={currentRider.bankAccount || ''} onChange={e => setCurrentRider({...currentRider, bankAccount: e.target.value})} required />
                     <div className="grid grid-cols-2 gap-4">
                        <Input label="IFSC Code" value={currentRider.ifsc || ''} onChange={e => setCurrentRider({...currentRider, ifsc: e.target.value.toUpperCase()})} required />
                        <Input label="Bank Name" value={currentRider.bankName || ''} onChange={e => setCurrentRider({...currentRider, bankName: e.target.value})} placeholder="Auto-fetched" />
                     </div>

                     <div className="border-2 border-dashed border-gray-300 rounded p-4 text-center cursor-pointer hover:bg-gray-50">
                        <Upload className="h-6 w-6 mx-auto text-gray-400 mb-2" />
                        <p className="text-sm text-gray-600">
                           {currentRider.bankProofUrl ? <span className="text-green-600 font-bold">File Uploaded</span> : 'Upload Cancelled Cheque / Passbook'}
                        </p>
                        <input 
                           type="file" 
                           className="hidden" 
                           id="bank-upload" 
                           onChange={(e) => {
                              if(e.target.files?.[0]) setCurrentRider({...currentRider, bankProofUrl: 'mock_url_bank.jpg'});
                           }}
                        />
                        <label htmlFor="bank-upload" className="absolute inset-0 cursor-pointer"></label>
                     </div>

                     <div className="pt-4 flex justify-between">
                        <Button type="button" variant="secondary" onClick={() => setStep(2)} className="w-auto">Back</Button>
                        <Button 
                           type="button" 
                           onClick={handleSave} 
                           className="bg-green-600 hover:bg-green-700"
                        >
                           <CheckCircle className="h-4 w-4 mr-2" /> Complete Onboarding
                        </Button>
                     </div>
                  </div>
               )}
            </form>
         </div>
      </Modal>

      {/* CAPACITY MODAL (Founder Only) */}
      <Modal
         isOpen={isCapacityModalOpen}
         onClose={() => setIsCapacityModalOpen(false)}
         title="Rider Capacity Controls"
      >
         {/* ... Existing Capacity Modal Content ... */}
         <div className="space-y-6">
            <div className="bg-purple-50 border border-purple-200 p-4 rounded text-sm text-purple-900">
               <h4 className="font-bold flex items-center mb-2"><ShieldCheck className="h-4 w-4 mr-2" /> Founder Override</h4>
               <p>Adjusting these limits overrides system defaults.</p>
            </div>
            {/* Reuse existing logic/inputs */}
            <div className="grid grid-cols-3 gap-4">
               <div>
                  <label className="block text-xs font-bold text-gray-500 mb-1">Max FWD</label>
                  <input type="number" className="w-full border rounded p-2 text-center" value={capacityProfile.maxFwd} onChange={e => setCapacityProfile({...capacityProfile, maxFwd: parseInt(e.target.value)})} />
               </div>
               <div>
                  <label className="block text-xs font-bold text-gray-500 mb-1">Max FM</label>
                  <input type="number" className="w-full border rounded p-2 text-center" value={capacityProfile.maxFm} onChange={e => setCapacityProfile({...capacityProfile, maxFm: parseInt(e.target.value)})} />
               </div>
               <div>
                  <label className="block text-xs font-bold text-gray-500 mb-1">Max RVP</label>
                  <input type="number" className="w-full border rounded p-2 text-center" value={capacityProfile.maxRvp} onChange={e => setCapacityProfile({...capacityProfile, maxRvp: parseInt(e.target.value)})} />
               </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
               <Button variant="secondary" onClick={() => setIsCapacityModalOpen(false)}>Cancel</Button>
               <Button onClick={handleSaveCapacity}>Confirm Override</Button>
            </div>
         </div>
      </Modal>
    </Layout>
  );
};
