// https://docs.pcloud.com/sdks/javascript.html
const { capitalizeWords } =  require('./common');

const apiDataDropbox = {
    account_id: 'dbid:AADf2WpGgqHHkicubXciIgTwAx9Jus5I9MQ',
    name: {
        given_name: 'zeus_5965',
        surname: 'artemis',
        familiar_name: 'zeus_5965',
        display_name: 'zeus_5965 artemis',
        abbreviated_name: 'ZA'
    },
    email: 'zeus5965mail@yandex.com',
    email_verified: true,
    disabled: false,
    country: 'IN',
    locale: 'en',
    referral_link: 'https://www.dropbox.com/referrals/AACjzmxnndFBNEOdo8alS8tzZQ9MnvyAUnY?src=app9-8262368',
    is_paired: false,
    account_type: { '.tag': 'basic' },
    root_info: {
        '.tag': 'user',
        root_namespace_id: '8049154080',
        home_namespace_id: '8049154080'
    },
    storage: {
        used: 1102571,
        allocation: { '.tag': 'individual', allocated: 2147483648 }
    },
    allocated: 2147483648,
    used: 1102571
};

const apiDataGdrive = {
    kind: 'drive#about',
    user: {
        kind: 'drive#user',
        displayName: 'svc-710@api-project-694802914105.iam.gserviceaccount.com',
        photoLink: 'https://lh3.googleusercontent.com/a/default-user=s64',
        me: true,
        permissionId: '10353241480334499086',
        emailAddress: 'svc-710@api-project-694802914105.iam.gserviceaccount.com'
    },
    storageQuota: {
        limit: '16106127360',
        usage: '0',
        usageInDrive: '0',
        usageInDriveTrash: '0'
    },
    maxImportSizes: {
        'application/vnd.google-apps.document': '10485760',
        'application/vnd.google-apps.spreadsheet': '104857600',
        'application/vnd.google-apps.presentation': '104857600',
        'application/vnd.google-apps.drawing': '2097152'
    },
    maxUploadSize: '5242880000000',
    appInstalled: false,
    canCreateTeamDrives: false,
    canCreateDrives: false
};

const nameObjectFormatter = (name) => {
    const parts = name.split(' ');
    if (parts.length === 1) {
        return {
            given: name.toLowerCase(),
            surname: '',
            familiar: name.toLowerCase(),
            display: capitalizeWords(name),
            abbreviated: name.toUpperCase()[0]
        };
    }

    return {
        given: name.toLowerCase(),
        surname: parts[1].toLowerCase(),
        familiar: name.toLowerCase(),
        display: capitalizeWords(name),
        abbreviated: `${parts[0].toUpperCase()[0]}${parts[1].toUpperCase()[0]}`
    }
}

module.exports = {
    nameObjectFormatter,
    mocks: {
        apiDataGdrive,
        apiDataDropbox
    },
    getMatchesSchema: {
        match_type: { '.tag': 'filename' },
        '.tag': 'file',
        id: '<String>',
        name: '<String>',
        path_lower: '<String>',
        path_display: '<String>',
        fileExtension: '<String>',
        client_modified: '<String>',
        server_modified: '<String>',
        rev: '<String>',
        size: '<Int>',
        is_downloadable: '<Bool>',
        content_hash: '<String>'
    },
    getAccountSchema: {
        account_id: '<string>',
        kind: '<string>',
        name: {
            given: '<string>',
            surname: '<string>',
            familiar: '<string>',
            display: '<string>',
            abbreviated: '<string>'
        },
        size: 'S',
        email: '<string>',
        email_verified: '<boolean>',
        disabled: '<boolean>',
        country: 'IN',
        locale: 'en',
        referral_link: '<string>',
        is_paired: false,
        account_type: { '.tag': 'basic' },
        root_info: {
            '.tag': 'user',
            root_namespace_id: 0,
            home_namespace_id: 0,
        },
        storage: {
            used: '<integer>',
            allocation: { '.tag': 'individual', allocated: '<integer>' }
        },
        storageInGB: {
            used: '<integer>',
            allocated: '<integer>',
        },
        allocated: '<integer>',
        used: '<integer>'
    }
}