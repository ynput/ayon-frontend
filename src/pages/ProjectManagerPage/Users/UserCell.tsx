import { $Any } from '@types'
import UserImage from '@shared/components/UserImage'
import * as Styled from './ProjectUserAccess.styled'

const UserCell = ({ user }: { user: $Any }) => {
  const { attrib, name, self, isMissing } = user
  return (
    <Styled.DataColumn>
      <UserImage name={name} highlight={self} size={22} />
      <span
        className="name"
        style={{ color: isMissing ? 'var(--color-hl-error)' : 'inherit' }}
        title={attrib?.fullName || name}
      >
        {attrib?.fullName || name}
      </span>
    </Styled.DataColumn>
  )
}

export default UserCell
