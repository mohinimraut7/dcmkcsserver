const ROLES = ['superadmin', 'collector', 'member'];
const CATEGORIES = ['constitutional', 'statutory', 'supreme_court', 'centrally_sponsored', 'administrative', 'inquiry_sit', 'state_appointed'];
const CADENCES = ['monthly', 'bi_monthly', 'quarterly', 'half_yearly', 'yearly', 'need_based', 'monthly_need'];
const MEMBER_TYPES = ['officer', 'ngo', 'public_representative', 'expert', 'other'];
const MEETING_STATUS = ['draft', 'agenda_sent', 'published', 'completed'];
const TASK_STATUS = ['assigned', 'in_progress', 'awaiting_approval', 'verified', 'closed'];
const OPEN_TASK = ['assigned', 'in_progress', 'awaiting_approval'];
const DONE_TASK = ['verified', 'closed'];
const DOC_TYPES = ['agenda', 'minutes', 'report', 'gr', 'action_plan', 'other'];
const REMINDER_DAYS = 7;

module.exports = { ROLES, CATEGORIES, CADENCES, MEMBER_TYPES, MEETING_STATUS, TASK_STATUS, OPEN_TASK, DONE_TASK, DOC_TYPES, REMINDER_DAYS };
