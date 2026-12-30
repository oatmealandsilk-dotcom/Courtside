import type { OPENING_FILE as File } from './openingFile';

/**
 * The first page a new visitor sees. The same photo at the same size, 446 KB instead of 825 (WebP at 80, made from
 * handshake.jpg), and `soft`, what stands in its place until it is in, as on the courts (COURT_SOFT).
 * A new photo needs new ones of both.
 */
export const OPENING_FILE: typeof File = {
  source: require('../../../../assets/welcome/handshake.webp'),
  soft: 'data:image/webp;base64,UklGRsABAABXRUJQVlA4ILQBAACQCgCdASo8ADMAPk0gjUQioiGY+40kKATEs4Bm0qHgqrEs51SmlV+Tg5HavUPcLflx+CS1er0/Q8tRqIlq0unEQ92hbTnkCQTx4TaExC6P8EXPVGR2FtSmsqe3PwAA/vzR9lSK5s77RwncG5vbvhT2Qy6muMo8fXbuhRzhoKShqKm4YZrmXu8tvqs2S0Zz5cJwv0MRGU52u23Y2YeHKAvfPoj9gqbiWE6gq21us14bV70pD/NQt7IXNPTdmljAPktC+fthRv/o2czuSeQkNy8Yn+DYY9C+3tp/fkbZGfFHqPDfiKgwX4XuXEFY0zK011uvp2iF4LOwIxPFevd5Mdv1h7vXL9PwU7e7Fp3jOlNM+xjkBs+g3OFIGlIJrde3k7hs7oLh/sAZ4fUWQqAq6rJbPV/tVJOtjoNMgAO+2aZpxsgBEcJB1l8ijTO26FQQCrNzUu2tcnSLXEyEteRNWNI7CV4C/FS91NvQC9e2TXBRhy1oiq9bYp35toaWLgqqFb2QnVi02pNzVwqtt6BvDwXnZYvr9Zn2Uh39bHbl1npi/KZXvPoDOVykNoDLdoF++qAAAAAA',
};
