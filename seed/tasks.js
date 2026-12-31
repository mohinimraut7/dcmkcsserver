// The five actions from the reference screens. [committee index, title, department, status, days to deadline, note]
const SAMPLE_TASKS = [
  [2, 'Installation of high-mast warning beacons at NH-48 Ghat black spot', 'Public Works', 'awaiting_approval', 12, 'PWD has completed pole foundations. Beacon testing report is attached.'],
  [1, 'Pre-monsoon desilting of river tributaries', 'Water Resources', 'in_progress', -9, 'Tendering delayed due to single bid. Second call issued.'],
  [3, 'FHTC tap water connection certification for 42 tribal hamlets', 'Water Supply', 'in_progress', 16, 'Third-party inspection is under way in 18 hamlets.'],
  [0, 'Approval of District Innovation Fund projects for smart agri-tech centres', 'Agriculture', 'closed', -4, 'Administrative sanction of ₹2.40 crore received.'],
  [4, 'Special poshan drive in 3 vulnerable blocks with high SAM/MAM index', 'Women & Child Development', 'in_progress', 21, 'Energy-dense nutrition supplement supplied to 214 anganwadis.'],
];

const TITLES = [
  'Submit taluka-wise progress report', 'Complete joint site inspection', 'Release pending grant to implementing agencies',
  'Prepare revised cost estimate', 'Verify beneficiary list and publish it at gram panchayats', 'Issue work order after tender approval',
  'Resolve pending land records', 'Hold awareness camp in tribal padas', 'Upload utilisation certificate', 'Appoint nodal officers for each taluka',
  'Clear pending grievances older than 30 days', 'Submit photographs of completed works', 'Prepare proposal for additional funds',
  'Repair damaged structures identified in survey', 'Conduct third-party quality audit',
];

const DECISIONS = [
  'Quarterly progress reviewed and accepted', 'Proposal for additional funds', 'Revised work schedule', 'Appointment of nodal officers',
  'Joint inspection of incomplete works', 'Proposal to extend contract period',
];

module.exports = { SAMPLE_TASKS, TITLES, DECISIONS };
