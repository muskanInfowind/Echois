import * as Linking from 'expo-linking';
const url = 'echois://auth/callback?type=recovery#access_token=123&refresh_token=456&expires_in=3600&token_type=bearer&type=recovery';
console.log(Linking.parse(url));
