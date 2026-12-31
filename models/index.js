module.exports = {
  User: require('./User'),
  Committee: require('./Committee'),
  Meeting: require('./Meeting'),
  Task: require('./Task'),
  Notification: require('./Notification'),
  Document: require('./Document'),
  Activity: require('./Activity'),
  Handover: require('./Handover'),
  ...require('./Counter'),
};
