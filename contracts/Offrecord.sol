// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {SafeTransferLib} from "solady/src/utils/SafeTransferLib.sol";
import {ECDSA} from "solady/src/utils/ECDSA.sol";
import {SSTORE2} from "solady/src/utils/SSTORE2.sol";
import {EIP712} from "solady/src/utils/EIP712.sol";

/// @title Offrecord: the reward is on the record, the person paid is not.
/// @notice A company locks a reward in public. Anyone can post a sealed tip. The company approves one tip.
/// The person behind it signs where the money goes, and anyone can submit that signature.
/// No owner, no admin, no pause, no upgrade, no fee.
contract Offrecord is EIP712 {
    enum State { None, Open, Approved, Paid, Returned }

    struct Case {
        address company;
        uint96 reward;
        uint40 tipsClose;
        uint40 decideBy;
        uint40 claimBy;
        uint32 tipCount;
        uint32 approvedTip;
        State state;
        bytes32 inboxKey;
        address brief;
    }

    struct Tip {
        uint32 caseId;
        uint40 postedAt;
        address claimKey;
        bytes32 lockHash;
        bytes32 lockKey;
        address envelope;
    }

    uint256 public constant ENVELOPE_SIZE = 2048;
    uint256 public constant MAX_BRIEF = 2000;
    uint256 public constant CLAIM_WINDOW = 90 days;
    bytes32 public constant CLAIM_TYPEHASH = keccak256("Claim(uint32 tipId,address payTo,uint40 validUntil,bytes32 lockKey)");

    address public immutable token;
    uint96 public immutable maxReward;

    uint32 public caseCount;
    uint32 public tipCount;
    mapping(uint32 => Case) internal _cases;
    mapping(uint32 => Tip) internal _tips;
    mapping(uint32 => uint32[]) internal _tipsOf;
    mapping(address => uint32) public tipOfKey;

    event CaseOpened(uint32 indexed caseId, address indexed company, uint96 reward, uint40 tipsClose, uint40 decideBy);
    event TipPosted(uint32 indexed caseId, uint32 indexed tipId, address claimKey);
    event TipApproved(uint32 indexed caseId, uint32 indexed tipId, uint40 claimBy);
    event RewardPaid(uint32 indexed caseId, uint32 indexed tipId, address payTo, uint96 reward);
    event RewardReturned(uint32 indexed caseId, uint96 reward);

    error BadReward();
    error BadDates();
    error BadBrief();
    error BadInboxKey();
    error BadEnvelope();
    error BadClaimKey();
    error NotOpen();
    error TipsClosed();
    error NotCompany();
    error TooLate();
    error TooEarly();
    error NotApproved();
    error QuoteExpired();
    error WrongLockKey();
    error BadPayTo();
    error BadSignature();

    constructor(address token_, uint96 maxReward_) {
        token = token_;
        maxReward = maxReward_;
    }

    function _domainNameAndVersion() internal pure override returns (string memory, string memory) {
        return ("Offrecord", "1");
    }

    // ---------- company ----------

    function openCase(uint96 reward, uint40 tipsClose, uint40 decideBy, bytes32 inboxKey, bytes calldata brief)
        external
        returns (uint32 caseId)
    {
        if (reward == 0 || reward > maxReward) revert BadReward();
        if (tipsClose <= block.timestamp || decideBy <= tipsClose || decideBy > block.timestamp + 365 days) revert BadDates();
        if (brief.length == 0 || brief.length > MAX_BRIEF) revert BadBrief();
        if (inboxKey == 0) revert BadInboxKey();
        caseId = ++caseCount;
        Case storage c = _cases[caseId];
        c.company = msg.sender;
        c.reward = reward;
        c.tipsClose = tipsClose;
        c.decideBy = decideBy;
        c.state = State.Open;
        c.inboxKey = inboxKey;
        c.brief = SSTORE2.write(brief);
        emit CaseOpened(caseId, msg.sender, reward, tipsClose, decideBy);
        SafeTransferLib.safeTransferFrom(token, msg.sender, address(this), reward);
    }

    function approve(uint32 tipId) external {
        uint32 caseId = _tips[tipId].caseId;
        Case storage c = _cases[caseId];
        if (c.company != msg.sender) revert NotCompany();
        if (c.state != State.Open) revert NotOpen();
        if (block.timestamp > c.decideBy) revert TooLate();
        c.state = State.Approved;
        c.approvedTip = tipId;
        c.claimBy = uint40(block.timestamp + CLAIM_WINDOW);
        emit TipApproved(caseId, tipId, c.claimBy);
    }

    /// Anyone may call. The money can only go back to the company.
    function returnReward(uint32 caseId) external {
        Case storage c = _cases[caseId];
        if (c.state == State.Open) {
            if (block.timestamp <= c.decideBy) revert TooEarly();
        } else if (c.state == State.Approved) {
            if (block.timestamp <= c.claimBy) revert TooEarly();
        } else {
            revert NotOpen();
        }
        c.state = State.Returned;
        emit RewardReturned(caseId, c.reward);
        SafeTransferLib.safeTransfer(token, c.company, c.reward);
    }

    // ---------- tipster (submitted by any relay) ----------

    function postTip(uint32 caseId, address claimKey, bytes32 lockHash, bytes calldata envelope)
        external
        returns (uint32 tipId)
    {
        Case storage c = _cases[caseId];
        if (c.state != State.Open) revert NotOpen();
        if (block.timestamp > c.tipsClose) revert TipsClosed();
        if (envelope.length != ENVELOPE_SIZE) revert BadEnvelope();
        if (claimKey == address(0) || tipOfKey[claimKey] != 0) revert BadClaimKey();
        tipId = ++tipCount;
        tipOfKey[claimKey] = tipId;
        _tips[tipId] = Tip(caseId, uint40(block.timestamp), claimKey, lockHash, 0, SSTORE2.write(envelope));
        _tipsOf[caseId].push(tipId);
        c.tipCount++;
        emit TipPosted(caseId, tipId, claimKey);
    }

    function claim(uint32 tipId, address payTo, uint40 validUntil, bytes32 lockKey, bytes calldata signature) external {
        Tip storage t = _tips[tipId];
        Case storage c = _cases[t.caseId];
        if (c.state != State.Approved || c.approvedTip != tipId) revert NotApproved();
        if (block.timestamp > validUntil) revert QuoteExpired();
        if (payTo == address(0) || payTo == address(this) || payTo == token) revert BadPayTo();
        if (t.lockHash != 0 && keccak256(abi.encode(lockKey)) != t.lockHash) revert WrongLockKey();
        bytes32 digest = _hashTypedData(keccak256(abi.encode(CLAIM_TYPEHASH, tipId, payTo, validUntil, lockKey)));
        if (ECDSA.tryRecoverCalldata(digest, signature) != t.claimKey) revert BadSignature();
        c.state = State.Paid;
        t.lockKey = lockKey;
        emit RewardPaid(t.caseId, tipId, payTo, c.reward);
        SafeTransferLib.safeTransfer(token, payTo, c.reward);
    }

    // ---------- reading, in as few calls as possible (each call crosses the mixnet) ----------

    function getCase(uint32 caseId) public view returns (Case memory c, bytes memory brief) {
        c = _cases[caseId];
        if (c.brief != address(0)) brief = SSTORE2.read(c.brief);
    }

    function getTips(uint32 caseId, uint256 from, uint256 count)
        external
        view
        returns (uint32[] memory ids, Tip[] memory tips, bytes[] memory envelopes)
    {
        uint32[] storage all = _tipsOf[caseId];
        uint256 n = from >= all.length ? 0 : all.length - from;
        if (n > count) n = count;
        ids = new uint32[](n);
        tips = new Tip[](n);
        envelopes = new bytes[](n);
        for (uint256 i; i < n; ++i) {
            ids[i] = all[from + i];
            tips[i] = _tips[ids[i]];
            envelopes[i] = SSTORE2.read(tips[i].envelope);
        }
    }

    /// Everything a returning tipster needs, from the claim key alone.
    function statusOf(address claimKey) external view returns (uint32 tipId, Tip memory t, Case memory c) {
        tipId = tipOfKey[claimKey];
        t = _tips[tipId];
        c = _cases[t.caseId];
    }
}
