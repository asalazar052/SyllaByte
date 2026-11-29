const { withEntitlementsPlist } = require('expo/config-plugins');

// This app schedules local reminders and does not register for remote push.
// expo-notifications skips adding APNs when enableRemoteNotifications is false,
// but existing native projects can retain an entitlement from an earlier prebuild.
module.exports = function withLocalNotifications(config) {
	return withEntitlementsPlist(config, (config) => {
		delete config.modResults['aps-environment'];
		return config;
	});
};
