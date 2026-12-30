import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api, { formatINR, MONTHS } from '../../services/api';

const Payslip = () => {
  const { id } = useParams();
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/payroll')
      .then(({ data }) => {
        if (!active) return;
        const found = data.find((p) => p._id === id);
        if (!found) setError('Payslip record not found or access denied.');
        else setRecord(found);
      })
      .catch(() => { if (active) setError('Failed to load payslip details'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const handleDownloadPDF = async () => {
    setDownloading(true);
    setError('');
    try {
      const res = await api.get(`/payslips/download/${id}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `payslip_${record?.employee?.employeeId || 'EMP'}_${record?.year}_${(record?.month || 0) + 1}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setError('Failed to download PDF payslip.');
    } finally {
      setDownloading(false);
    }
  };

  if (loading) return <div className="text-sm text-slate-500 p-4">Loading payslip...</div>;
  if (error && !record) return <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>;

  const totalDed = (record.taxDeduction || 0) + (record.otherDeductions || 0) + (record.unpaidLeaveDeduction || 0);

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex justify-between items-center">
        <Link to="/payroll" className="text-sm text-[#1e3a5f] hover:underline">Back to Payroll</Link>
        <button type="button" onClick={handleDownloadPDF} disabled={downloading} className="px-4 py-2 bg-[#1e3a5f] text-white text-sm font-medium rounded-lg hover:bg-[#172e4c] disabled:opacity-50">
          {downloading ? 'Generating PDF...' : 'Download PDF'}
        </button>
      </div>

      {error && <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>}

      <div className="card-surface p-6 space-y-6">
        <div className="text-center border-b border-slate-100 pb-4">
          <h2 className="text-xl font-bold text-slate-900">SmartPay — Sample Payslip</h2>
          <p className="text-xs text-slate-500 mt-1">{MONTHS[record.month]} {record.year} · Illustrative calculation only</p>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><span className="text-slate-500">Employee:</span> <strong>{record.employee?.fullName}</strong></div>
          <div><span className="text-slate-500">ID:</span> {record.employee?.employeeId}</div>
          <div><span className="text-slate-500">Department:</span> {record.employee?.department?.name || 'Unassigned'}</div>
          <div><span className="text-slate-500">Status:</span> <span className="capitalize font-medium">{record.status}</span></div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900 border-b border-slate-100 pb-1">Earnings</h3>
            <div className="flex justify-between"><span>Basic Salary</span><span>{formatINR(record.basicSalary)}</span></div>
            <div className="flex justify-between"><span>HRA</span><span>{formatINR(record.hra)}</span></div>
            <div className="flex justify-between"><span>Transport</span><span>{formatINR(record.transportAllowance)}</span></div>
            <div className="flex justify-between"><span>Other Allowances</span><span>{formatINR(record.otherAllowances)}</span></div>
            <div className="flex justify-between"><span>Overtime</span><span>{formatINR(record.overtime)}</span></div>
            <div className="flex justify-between font-semibold pt-2 border-t border-slate-100"><span>Gross</span><span>{formatINR(record.grossSalary)}</span></div>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900 border-b border-slate-100 pb-1">Deductions (Sample)</h3>
            <div className="flex justify-between"><span>Sample Tax</span><span>{formatINR(record.taxDeduction)}</span></div>
            <div className="flex justify-between"><span>Sample Other</span><span>{formatINR(record.otherDeductions)}</span></div>
            <div className="flex justify-between"><span>Unpaid Leave</span><span>{formatINR(record.unpaidLeaveDeduction)}</span></div>
            <div className="flex justify-between font-semibold pt-2 border-t border-slate-100"><span>Total Deductions</span><span>{formatINR(totalDed)}</span></div>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#edf2f7] flex justify-between items-center">
          <span className="text-sm font-semibold text-slate-700">Sample Net Salary</span>
          <span className="text-2xl font-bold text-[#1e3a5f]">{formatINR(record.netSalary)}</span>
        </div>

        <p className="text-[11px] text-center text-slate-500">
          Disclaimer: Figures are sample calculations for portfolio demonstration only and do not represent verified legal or statutory payroll compliance.
        </p>
      </div>
    </div>
  );
};

export default Payslip;
