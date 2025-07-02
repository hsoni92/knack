import MongoConnect from '../mongodb.js';
import { config } from '../common.js';
import { get, set, difference } from 'lodash-es';

const artemisdbURI = get(config, 'artemis.uri', '');
const artemisDB = get(config, 'artemis.database', '');
const COLLECTION = {
    ARTEMIS: 'artemis_nodes',
    EMAIL: 'email_nodes'
}

class ArtemisDatabase {
    constructor() {
        this.artemisDb = new MongoConnect(artemisdbURI, artemisDB, COLLECTION.ARTEMIS);
        this.emailDb = new MongoConnect(artemisdbURI, artemisDB, COLLECTION.EMAIL);
    }

    async listStorageNodes() {
        return await this.artemisDb.getAll();
    }

    async listEmailNodes() {
        return await this.emailDb.getAll();
    }

    async relationships() {
        const response = { emails: [], storage: {} };
        const emails = await this.listEmailNodes();
        const storageNodes = await this.listStorageNodes();
        const allRegisteredEmails = emails.map((node) => node.email);
        const allStorageEmails = storageNodes.map((node) => node.email);
        const unregisteredEmails = difference(allStorageEmails, allRegisteredEmails);
        const unusedEmails = difference(allRegisteredEmails, allStorageEmails);

        for (let i = 0; i < emails.length; i++) {
            const associatedStorages = storageNodes.filter((node) => {
                return node.email === emails[i].email;
            });
            set(emails, `[${i}].storages`, associatedStorages.map((node) => {
                return {
                    id: node.uuid,
                    name: node.name,
                    type: node.type,
                    password: node.login_password,
                };
            }));
        }
        response.emails = emails;
        response.unregistered = unregisteredEmails;
        response.unused = unusedEmails;
        return response;;
    }
}

export default ArtemisDatabase;
