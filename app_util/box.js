https://github.com/box/box-typescript-sdk-gen
const BoxSDK = require('box-node-sdk');

const getAccount = async () => {
    const response = {
        data: {},
        error: '',
        status: 'success'
    };
    let accountInfo = {};
    const sdk = new BoxSDK({
        clientID: '262afrp2loadvxl88c5kz4cl05fot30d',
        clientSecret: 'g7TekImAbxxc17KJc0yKi8lnWAPTf0C5',
        appAuth: {
            keyID: 'psuhfwfa',
            privateKey: '-----BEGIN ENCRYPTED PRIVATE KEY-----\nMIIFDjBABgkqhkiG9w0BBQ0wMzAbBgkqhkiG9w0BBQwwDgQI8oVW4AQJq5MCAggA\nMBQGCCqGSIb3DQMHBAh0ULj2VXnzhgSCBMjY0BNTEWxJ4iCOkKQTnGLVHsarS88P\nbMzayel1UZZhV9FQRYCvwPI2QgfTlFOcIPM6Y/E7Pga7LvQ2xyeId9FRkSnjI1Fa\nMd7pCMMP7E+oq1mRQF3hk4ExV5mHWuuLGH0ZKstSg8O8lKxcxic8w+S7ORYharA1\nWAIbklgOvmfJSTth13y7aq4YHKJAZeeK0zk/XVIaTggIT/t5fd+Jvpj8b1inA4sM\na1J18EIRguy1Xv9ttMeiO8NJnDv1UxOX8QjmV13rtvWyZsW33cI6YYSt3cV9mxUG\n4iO6tNK5YTj2HD1r8o750SEcng1xNd8ZX4QiJpBiwjflY8eEJ8uzcCqDDqWFp5cZ\nONO+1eVDZgjIJAFAtFSALbq0Vrtk9vXVYK2Zf/0JOk5v7E71lQ7nRqUYONbwKC/D\nilobHh4tzv6i2l9KL9OBlAIv1qtOplltDOtaMbctcwutpUbCWCgHqGHhlIeXQHIJ\nE/QqVEmAakLM7g4e+2ZtTz7TsSw4kP6M19+0ug0qgU6LVDWzXaU/hvFDFaBrYSQR\na+LDV1ReMPE4URWnlDmoLJ9FfONP/LazhR4RTWxY0XmotwIGOds5oNu7c9pITmij\nsIGxRQjmdHASAkfW2Yid2mkrpmyx7xQOOa+ORaB8M6YGTpe5UZuSQ6F7f/fGZjNZ\n8e4xmRIg2SorUNIViYbl1vYRfGYnK2puSh+SpROdhKie4HARruTyHAdCSsK5u3km\nQbyP6jt+7pU51YdV46FxuPivTId2S688KB33z6KOmuJdxvNdzHX7ZwYPC2L7gSGr\nSe/6MUz9hQq7emUSI6nEXzrJ30hviTsvV7UlP/OXF/3qP9rd0VyDudfbWlMVlWo3\ncCPoGGhrVwjb6SNGJQsNhMVq2td5qfzYYmD2VYLS7wBSO15vtp5UovyKYYpqLvOZ\nw9J+t6MsHFUvPlKYPRMdVGB2pFI7KVMGyVWgr6QYF7Mjg9ztm1wgr7n81tjQYETg\n8sY6GFdTVt7kdq0tPIi9NYvSnrGgtV/q3NQ6t/XbTACkMbBFswu+KqheQKYGQmiq\nflDoShwsTDv2KlrnBl7GBoYa1iyn3KpZtBKH5RFd4Lbb3D+lrN7h9BfEW0iV+SEf\nyHpPSxSMeCpXrA2pfCjA1a6pbC4obw05QjbZ5PTJRCONxFc5Xta92QPKIOnuLF4f\n+z7QDdrj+Qz4z6OKOjL5Z3ECZZ3hsbWgatWam8/b5OX65am2mphzUrcQm3PKNCb2\nTYfw6wxxjCa5gze8imVywCrb6XVKumwv+QALDGUQqRT9phU5itrk0o17i0eEQBQL\n7q8f8qo83DlaYHptb9qnGd+tvxraV6h2z3HmNuUkaW9DuQ/wZsZ78qPEE7HPibfA\nT7JE1EbDjVWQmVx8KJnvI1c69bVMLsIxOzdtGSafPbq1seV64buexF4W6w7awfhh\nEhV+W5/aRUDUq1TI3+xIx8kpgjwJZitjO2cKrJGfYlfs9tikM7ssrEJm0mRK2NEz\nxv4VSPvzCGZflhiriEdMFwnWhVpaBXq1uQN9jwuyCS23qHptkMf/s5dxTniZ5Uim\nXvkNtjkJEmEplVwYvYxVE8Ob43NgNDi7L8UEdPwdCA4feXV7wu1Z8NS3fPtFozWN\nzkA=\n-----END ENCRYPTED PRIVATE KEY-----\n',
            passphrase: 'e0b041dbc0d07f247180b55bb6a3280a'
        }
    });
    // Get an app user or managed user client
    const client = sdk.getAppAuthClient('user', '25295535133');
    try {
        const result = await client.users.get(client.CURRENT_USER_ID);
        console.log('result', result);
    } catch (err) {
        console.log('some error!', err.toString());
    }
}
getAccount();