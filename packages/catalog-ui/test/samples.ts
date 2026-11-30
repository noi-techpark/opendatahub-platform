import gtfsRtVehiclePositions from './samples/gtfs-rt-vehicle-positions.json?raw'
import siriVm from './samples/siri-vm.xml?raw'

/** Three vehicles of the STA feed as the Open Data Hub serves it (GTFS-RT JSON), trimmed. */
export const gtfsSample = gtfsRtVehiclePositions

/** Three vehicle activities of the SIRI VM feed of SAD-trains, trimmed. */
export const siriSample = siriVm

/** The same STA feed as the Open Data Hub serves it as protobuf (header and three vehicles, trimmed), in base64. */
const gtfsRtProtobufBase64 =
  'Cg0KAzIuMBAAGLawt9gGEnIKBDMxMDEiago0ChY1Ny5UMS44NC0yNjMtMjZhLTMuMy5IGggyMDI2MTEzMCAAKgw4NC0yNjMtMjZhLTMwABIKDfKBOkIVklwsQSACKP2vt9gGOhFpdDoyMjAyMToxMDM6MDoyOEILCgQzMTAxEgMyNjMScQoDNjI5ImoKMwoWNDA5LlRBLjEtMjAxLTI2YS01LjUuSBoIMjAyNjExMzAgACoLMS0yMDEtMjZhLTUwABIKDXaxOkIV8WMyQSABKNSvt9gGOhNpdDoyMjAyMToyMTA6MToyMDYzQgoKAzYyORIDMjAxEncKBDkxMDYibwo2Chc3Mi5UQS44OC00NjAtMjZhLTE1LjcuSBoIMjAyNjExMzAgACoNODgtNDYwLTI2YS0xNTAAEgoNQxw7QhVoIj5BIAIo/a+32AY6FGl0OjIyMDIxOjEyMzg6MDo3MzAyQgsKBDkxMDYSAzQ2MA=='

export const gtfsProtobufSample = () =>
  Uint8Array.from(atob(gtfsRtProtobufBase64), (char) => char.charCodeAt(0))
