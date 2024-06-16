const Koofr = require('koofr');

class KoofrExtended extends Koofr {
  constructor(endpoint) {
    super(endpoint);
  }

  searchFiles(query) {
    const path = '/api/v2.1/search';
    const options = {
      json: { query: query }
    };

    return this.request('GET', path, options)
      .then((res) => {
        if (res.statusCode !== 200) {
          throw res;
        }
        return res.json;
      })
      .catch((err) => {
        console.error(err);
      });
  }
}

module.exports = KoofrExtended;