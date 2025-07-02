const i18n = require('./i18n.json');
const _ = require('lodash-es');

module.exports = {
    resolveI18n: (key) => {
        return _.isUndefined(i18n[key]) ? key : i18n[key];
    }
}