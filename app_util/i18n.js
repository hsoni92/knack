const i18n = require('./i18n.json');
module.exports = {
    resolveI18n: (key) => {
        return i18n[key];
    }
}