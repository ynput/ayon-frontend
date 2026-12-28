import styled from 'styled-components'
import UserImage from '@shared/components/UserImage'

const Cell = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-large);
  min-width: 0;

  .user-image {
    flex-shrink: 0;
  }

  .name {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  &.missing .name {
    color: var(--color-hl-error);
  }
`

interface UserCellProps {
  name: string
  // the user name without one
  fullName?: string | null
  // the signed in user
  self?: boolean
  isMissing?: boolean
  missingReason?: string
}

/** A user in a table: the avatar and the name */
const UserCell = ({ name, fullName, self, isMissing, missingReason }: UserCellProps) => (
  <Cell className={isMissing ? 'missing' : undefined} data-tooltip={missingReason}>
    <UserImage name={name} highlight={self} size={20} />
    <span className="name" title={fullName || name}>
      {fullName || name}
    </span>
  </Cell>
)

export default UserCell
