import dns from "node:dns";
import net from "node:net";

/**
 * Keeps requests to addresses that people give (webhooks, link previews) out of this machine and its
 * private networks.
 */

/** The ports of ordinary sites: on others the machine's own public address may answer with something inner. */
export const PUBLIC_PORTS = ["", "443", "80", "88", "8443"];

const blocked4 = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]
] as const) {
  blocked4.addSubnet(address, prefix);
}
// Of IPv6 only ordinary public addresses are let through, without those that wrap an IPv4 one.
const public6 = new net.BlockList();
public6.addSubnet("2000::", 3, "ipv6");
const blocked6 = new net.BlockList();
blocked6.addSubnet("2001::", 23, "ipv6");
blocked6.addSubnet("2001:db8::", 32, "ipv6");
blocked6.addSubnet("2002::", 16, "ipv6");

export type AddressCheck = (address: string) => boolean;

export const isPublicAddress: AddressCheck = (address) =>
  net.isIPv4(address)
    ? !blocked4.check(address)
    : public6.check(address, "ipv6") && !blocked6.check(address, "ipv6");

export const reserved = () => new Error("IP address is reserved");
export const hostOf = (url: URL) => url.hostname.replace(/^\[|\]$/g, "");

/** No lookup happens for a bare address, so it is checked before the request. */
export function checkBareAddress(url: URL, isAllowed: AddressCheck) {
  const host = hostOf(url);
  if (net.isIP(host) && !isAllowed(host)) throw reserved();
}

/** Checks the very address the connection then goes to, so a changed DNS answer can't slip past. */
export const guardedLookup = (isAllowed: AddressCheck): net.LookupFunction => (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "");
    if (!addresses.every((a) => isAllowed(a.address))) return callback(reserved(), "");
    if (options.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
};
