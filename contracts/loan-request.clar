;; This contract manages the creation, funding, and basic lifecycle of loan requests
;; from farmers using Crop Yield NFTs as collateral. It integrates with other contracts
;; like CropYieldNFT for collateral validation, CollateralEscrow for secure holding,
;; LendingPool for funding aggregation, and UserRegistry for verification.
;;
;; Features:
;; - Create loan requests with detailed terms and collateral attachment
;; - Update loan terms before funding
;; - Cancel pending loans
;; - Track funding progress and status changes
;; - Integrate with oracles for risk assessment
;; - Support for partial funding and multiple lenders
;; - Robust error handling and access controls
;; - Read-only functions for querying loan details and history

;; Constants
(define-constant ERR-UNAUTHORIZED (err u100))
(define-constant ERR-INVALID-AMOUNT (err u101))
(define-constant ERR-INVALID-RATE (err u102))
(define-constant ERR-INVALID-DURATION (err u103))
(define-constant ERR-LOAN-NOT-FOUND (err u104))
(define-constant ERR-LOAN-NOT-PENDING (err u105))
(define-constant ERR-COLLATERAL-INVALID (err u106))
(define-constant ERR-USER-NOT-REGISTERED (err u107))
(define-constant ERR-ALREADY-FUNDED (err u108))
(define-constant ERR-INSUFFICIENT-FUNDING (err u109))
(define-constant ERR-MAX-COLLATERALS-EXCEEDED (err u110))
(define-constant ERR-INVALID-STATUS (err u111))
(define-constant ERR-RISK-ASSESSMENT-FAILED (err u112))
(define-constant ERR-LOAN-EXPIRED (err u113))
(define-constant ERR-INVALID-PARAMETER (err u114))
(define-constant ERR-INVALID-STRING (err u115))

(define-constant MAX-INTEREST-RATE u2000) ;; 20.00% in basis points
(define-constant MIN-LOAN-AMOUNT u1000000) ;; Assuming STX microstacks, 1000 STX min
(define-constant MAX-LOAN-AMOUNT u100000000000) ;; 100,000 STX max
(define-constant MIN_DURATION u30) ;; 30 blocks ~5 hours min for testing, in prod days
(define-constant MAX_DURATION u105120) ;; ~2 years in blocks (10min blocks)
(define-constant MAX-COLLATERALS u5) ;; Max NFTs per loan
(define-constant MAX-DESCRIPTION-LEN u500)
(define-constant MAX-LOCATION-LEN u100)
(define-constant MAX-CROP-TYPE-LEN u50)
(define-constant MAX-NOTES-LEN u1000)

(define-constant LOAN-STATUS-PENDING "pending")
(define-constant LOAN-STATUS-FUNDING "funding")
(define-constant LOAN-STATUS-FUNDED "funded")
(define-constant LOAN-STATUS-REPAID "repaid")
(define-constant LOAN-STATUS-DEFAULTED "defaulted")
(define-constant LOAN-STATUS-CANCELLED "cancelled")

;; Data Variables
(define-data-var loan-counter uint u0)
(define-data-var platform-fee-basis-points uint u50) ;; 0.50%
(define-data-var risk-threshold uint u70) ;; 70% LTV or similar

;; Data Maps
(define-map loans
  { loan-id: uint }
  {
    farmer: principal,
    amount-requested: uint,
    amount-funded: uint,
    interest-rate: uint, ;; in basis points, e.g., 500 = 5.00%
    duration: uint, ;; in blocks
    collateral-nfts: (list 5 uint), ;; List of NFT IDs from CropYieldNFT
    status: (string-ascii 20),
    created-at: uint,
    funded-at: (optional uint),
    expiry-at: (optional uint),
    risk-score: uint, ;; 0-100, higher better
    description: (string-utf8 500)
  }
)

(define-map loan-funding-history
  { loan-id: uint, lender: principal }
  { amount: uint, timestamp: uint }
)

(define-map loan-metadata
  { loan-id: uint }
  {
    farm-location: (string-ascii 100),
    crop-type: (string-ascii 50),
    expected-yield: uint,
    additional-notes: (string-utf8 1000)
  }
)

;; Private Functions
(define-private (is-user-registered (user principal))
  ;; Mock integration with UserRegistry; in real: (contract-call? .UserRegistry is-registered user)
  (ok true)
)

(define-private (validate-collateral (nft-id uint))
  ;; Mock integration with CropYieldNFT; in real: (contract-call? .CropYieldNFT owner-of nft-id)
  (ok tx-sender)
)

(define-private (escrow-collateral (nft-ids (list 5 uint)))
  (fold escrow-single nft-ids (ok true))
)

(define-private (escrow-single (nft-id uint) (result (response bool uint)))
  (match result
    success (contract-call? .CropYieldNFT transfer nft-id tx-sender .CollateralEscrow)
    error result
  )
)

(define-private (calculate-platform-fee (amount uint))
  (/ (* amount (var-get platform-fee-basis-points)) u10000)
)

(define-private (assess-risk (expected-yield uint) (amount uint))
  ;; Simple mock; integrate with YieldOracle for real assessment
  (if (>= expected-yield amount) u80 u60) ;; Dummy score
)

(define-private (validate-string-length (str (string-utf8 1000)) (max-len uint))
  (<= (len str) max-len)
)

(define-private (validate-ascii-string-length (str (string-ascii 100)) (max-len uint))
  (<= (len str) max-len)
)

;; Public Functions
(define-public (create-loan 
  (amount uint) 
  (interest-rate uint) 
  (duration uint) 
  (nft-ids (list 5 uint))
  (description (string-utf8 500))
  (farm-location (string-ascii 100))
  (crop-type (string-ascii 50))
  (expected-yield uint)
  (additional-notes (string-utf8 1000)))
  (let (
    (loan-id (+ (var-get loan-counter) u1))
    (risk-score (assess-risk expected-yield amount))
  )
    (asserts! (is-ok (is-user-registered tx-sender)) ERR-USER-NOT-REGISTERED)
    (asserts! (and (>= amount MIN-LOAN-AMOUNT) (<= amount MAX-LOAN-AMOUNT)) ERR-INVALID-AMOUNT)
    (asserts! (and (> interest-rate u0) (<= interest-rate MAX-INTEREST-RATE)) ERR-INVALID-RATE)
    (asserts! (and (>= duration MIN_DURATION) (<= duration MAX_DURATION)) ERR-INVALID-DURATION)
    (asserts! (> (len nft-ids) u0) ERR-COLLATERAL-INVALID)
    (asserts! (<= (len nft-ids) MAX-COLLATERALS) ERR-MAX-COLLATERALS-EXCEEDED)
    (asserts! (>= risk-score (var-get risk-threshold)) ERR-RISK-ASSESSMENT-FAILED)
    (asserts! (validate-string-length description MAX-DESCRIPTION-LEN) ERR-INVALID-STRING)
    (asserts! (validate-ascii-string-length farm-location MAX-LOCATION-LEN) ERR-INVALID-STRING)
    (asserts! (validate-ascii-string-length crop-type MAX-CROP-TYPE-LEN) ERR-INVALID-STRING)
    (asserts! (validate-string-length additional-notes MAX-NOTES-LEN) ERR-INVALID-STRING)
    (try! (escrow-collateral nft-ids))
    (map-set loans { loan-id: loan-id }
      {
        farmer: tx-sender,
        amount-requested: amount,
        amount-funded: u0,
        interest-rate: interest-rate,
        duration: duration,
        collateral-nfts: nft-ids,
        status: LOAN-STATUS-PENDING,
        created-at: block-height,
        funded-at: none,
        expiry-at: none,
        risk-score: risk-score,
        description: description
      }
    )
    (map-set loan-metadata { loan-id: loan-id }
      {
        farm-location: farm-location,
        crop-type: crop-type,
        expected-yield: expected-yield,
        additional-notes: additional-notes
      }
    )
    (var-set loan-counter loan-id)
    (print { event: "loan-created", loan-id: loan-id, farmer: tx-sender })
    (ok loan-id)
  )
)

(define-public (update-loan-terms 
  (loan-id uint) 
  (new-amount (optional uint)) 
  (new-rate (optional uint)) 
  (new-duration (optional uint))
  (new-description (optional (string-utf8 500))))
  (let (
    (loan (unwrap! (map-get? loans { loan-id: loaned }) ERR-LOAN-NOT-FOUND))
    (updated-amount (default-to (get amount-requested loan) new-amount))
    (updated-rate (default-to (get interest-rate loan) new-rate))
    (updated-duration (default-to (get duration loan) new-duration))
    (updated-description (default-to (get description loan) new-description))
  )
    (asserts! (is-eq (get farmer loan) tx-sender) ERR-UNAUTHORIZED)
    (asserts! (is-eq (get status loan) LOAN-STATUS-PENDING) ERR-LOAN-NOT-PENDING)
    (asserts! (and (>= updated-amount MIN-LOAN-AMOUNT) (<= updated-amount MAX-LOAN-AMOUNT)) ERR-INVALID-AMOUNT)
    (asserts! (and (> updated-rate u0) (<= updated-rate MAX-INTEREST-RATE)) ERR-INVALID-RATE)
    (asserts! (and (>= updated-duration MIN_DURATION) (<= updated-duration MAX_DURATION)) ERR-INVALID-DURATION)
    (asserts! (validate-string-length updated-description MAX-DESCRIPTION-LEN) ERR-INVALID-STRING)
    (map-set loans { loan-id: loan-id }
      (merge loan {
        amount-requested: updated-amount,
        interest-rate: updated-rate,
        duration: updated-duration,
        description: updated-description
      })
    )
    (print { event: "loan-updated", loan-id: loan-id })
    (ok true)
  )
)

(define-public (cancel-loan (loan-id uint))
  (let ((loan (unwrap! (map-get? loans { loan-id: loan-id }) ERR-LOAN-NOT-FOUND)))
    (asserts! (is-eq (get farmer loan) tx-sender) ERR-UNAUTHORIZED)
    (asserts! (is-eq (get status loan) LOAN-STATUS-PENDING) ERR-LOAN-NOT-PENDING)
    (asserts! (is-eq (get amount-funded loan) u0) ERR-ALREADY-FUNDED)
    ;; Release collateral from escrow
    (try! (as-contract (fold release-single (get collateral-nfts loan) (ok true))))
    (map-set loans { loan-id: loan-id } (merge loan { status: LOAN-STATUS-CANCELLED }))
    (print { event: "loan-cancelled", loan-id: loan-id })
    (ok true)
  )
)

(define-private (release-single (nft-id uint) (result (response bool uint)))
  (match result
    success (contract-call? .CollateralEscrow release-nft nft-id (as-contract tx-sender))
    error result
  )
)

(define-public (fund-loan (loan-id uint) (fund-amount uint))
  (let (
    (loan (unwrap! (map-get? loans { loan-id: loan-id }) ERR-LOAN-NOT-FOUND))
    (new-funded (+ (get amount-funded loan) fund-amount))
    (requested (get amount-requested loan))
  )
    (asserts! (or (is-eq (get status loan) LOAN-STATUS-PENDING) (is-eq (get status loan) LOAN-STATUS-FUNDING)) ERR-INVALID-STATUS)
    (asserts! (> fund-amount u0) ERR-INVALID-AMOUNT)
    (asserts! (<= new-funded requested) ERR-INVALID-AMOUNT)
    ;; Transfer funds to LendingPool or escrow; mock transfer
    (try! (stx-transfer? fund-amount tx-sender .LendingPool))
    (map-set loan-funding-history { loan-id: loan-id, lender: tx-sender }
      { amount: fund-amount, timestamp: block-height }
    )
    (map-set loans { loan-id: loan-id } (merge loan { amount-funded: new-funded }))
    (if (>= new-funded requested)
      (begin
        (map-set loans { loan-id: loan-id } (merge loan {
          status: LOAN-STATUS-FUNDED,
          funded-at: (some block-height),
          expiry-at: (some (+ block-height (get duration loan)))
        }))
        ;; Disburse to farmer minus fee
        (try! (as-contract (stx-transfer? (- requested (calculate-platform-fee requested)) .LendingPool (get farmer loan))))
        (print { event: "loan-fully-funded", loan-id: loan-id })
      )
      (map-set loans { loan-id: loan-id } (merge loan { status: LOAN-STATUS-FUNDING }))
    )
    (print { event: "loan-funded", loan-id: loan-id, amount: fund-amount, lender: tx-sender })
    (ok true)
  )
)

(define-public (set-platform-fee (new-fee uint))
  ;; Assume governed; for now, admin only
  (asserts! (is-eq tx-sender 'SP000000000000000000002Q6VF78) ERR-UNAUTHORIZED) ;; Mock admin
  (asserts! (<= new-fee u500) ERR-INVALID-PARAMETER)
  (var-set platform-fee-basis-points new-fee)
  (ok true)
)

(define-public (set-risk-threshold (new-threshold uint))
  (asserts! (is-eq tx-sender 'SP000000000000000000002Q6VF78) ERR-UNAUTHORIZED)
  (asserts! (and (>= new-threshold u50) (<= new-threshold u90)) ERR-INVALID-PARAMETER)
  (var-set risk-threshold new-threshold)
  (ok true)
)

;; Read-Only Functions
(define-read-only (get-loan-details (loan-id uint))
  (map-get? loans { loan-id: loan-id })
)

(define-read-only (get-loan-metadata (loan-id uint))
  (map-get? loan-metadata { loan-id: loan-id })
)

(define-read-only (get-loan-funding (loan-id uint) (lender principal))
  (map-get? loan-funding-history { loan-id: loan-id, lender: lender })
)

(define-read-only (get-platform-fee)
  (var-get platform-fee-basis-points)
)

(define-read-only (get-risk-threshold)
  (var-get risk-threshold)
)

(define-read-only (calculate-interest (loan-id uint))
  (let ((loan (unwrap! (map-get? loans { loan-id: loan-id }) none)))
    (if (is-eq (get status loan) LOAN-STATUS-FUNDED)
      (/ (* (get amount-requested loan) (get interest-rate loan)) u10000)
      u0
    )
  )
)

(define-read-only (is-loan-expired (loan-id uint))
  (let ((loan (unwrap! (map-get? loans { loan-id: loan-id }) false)))
    (match (get expiry-at loan)
      expiry (> block-height expiry)
      false
    )
  )
)

(define-public (request-extension (loan-id uint) (additional-blocks uint))
  (let ((loan (unwrap! (map-get? loans { loan-id: loan-id }) ERR-LOAN-NOT-FOUND)))
    (asserts! (is-eq (get farmer loan) tx-sender) ERR-UNAUTHORIZED)
    (asserts! (is-eq (get status loan) LOAN-STATUS-FUNDED) ERR-INVALID-STATUS)
    (asserts! (<= additional-blocks u52560) ERR-INVALID-DURATION) ;; ~1 year
    (map-set loans { loan-id: loan-id } (merge loan {
      expiry-at: (some (+ (unwrap! (get expiry-at loan) ERR-LOAN-NOT-FOUND) additional-blocks))
    }))
    (print { event: "loan-extension-requested", loan-id: loan-id, additional: additional-blocks })
    (ok true)
  )
)

(define-public (update-risk-score (loan-id uint) (new-score uint))
  ;; Oracle or admin only
  (asserts! (is-eq tx-sender .YieldOracle) ERR-UNAUTHORIZED)
  (asserts! (<= new-score u100) ERR-INVALID-PARAMETER)
  (match (map-get? loans { loan-id: loan-id })
    loan (map-set loans { loan-id: loan-id } (merge loan { risk-score: new-score }))
    (ok false)
  )
  (ok true)
)