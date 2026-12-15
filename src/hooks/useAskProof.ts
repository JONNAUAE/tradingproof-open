export interface UseAskProofReturn {
    canAskProof: boolean;
    askProof: (text: string) => boolean;
}
const OFF: UseAskProofReturn = Object.freeze({ canAskProof: false, askProof: () => false });
export function useAskProof(): UseAskProofReturn {
    return OFF;
}
export default useAskProof;
